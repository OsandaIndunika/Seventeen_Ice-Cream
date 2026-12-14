import {
    useEffect,
    useId,
    useRef,
    useState,
  } from "react";
  
  import {
    X,
    HandCoins,
    Store,
    Truck,
    UserRound,
    CalendarDays,
    AlertTriangle,
    AlertCircle,
    CheckCircle2,
    Clock3,
    Loader2,
    ShieldCheck,
    Info,
  } from "lucide-react";
  
  import {
    normalizeMoneyAmount,
    normalizeConfirmSettlementRequest,
    createSettlementRequestKey,
  } from "../services/adminCashSettlementApi";
  
  // =====================================================
  // SHARED STYLES
  // =====================================================
  
  const INPUT_CLASS =
    "w-full rounded-xl border border-[#E5EAF5] " +
    "bg-white px-4 py-3 text-sm text-[#17265B] " +
    "outline-none transition focus:border-[#3654FF] " +
    "focus:ring-2 focus:ring-[#3654FF]/10 " +
    "disabled:bg-slate-50 disabled:opacity-60";
  
  const PRIMARY_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl bg-[#3654FF] px-5 py-3 text-xs " +
    "font-bold text-white transition hover:bg-[#2845E5] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  const SECONDARY_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-5 py-3 text-xs font-bold text-[#17265B] " +
    "transition hover:bg-[#EDF1FF] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  const MAX_REMARKS_LENGTH = 2000;
  
  // =====================================================
  // EXACT MONEY HELPERS
  // =====================================================
  
  function toCents(value) {
    try {
      return BigInt(
        normalizeMoneyAmount(value).replace(".", "")
      );
    } catch {
      return null;
    }
  }
  
  function centsToDecimal(cents) {
    if (typeof cents !== "bigint" || cents < 0n) {
      return "";
    }
  
    const value = cents.toString().padStart(3, "0");
  
    return (
      value.slice(0, -2) +
      "." +
      value.slice(-2)
    );
  }
  
  function formatCents(cents) {
    if (typeof cents !== "bigint") {
      return "—";
    }
  
    const decimal = centsToDecimal(cents);
  
    if (!decimal) {
      return "—";
    }
  
    const [whole, fraction] = decimal.split(".");
  
    return (
      "Rs. " +
      BigInt(whole).toLocaleString("en-LK") +
      "." +
      fraction
    );
  }
  
  function formatMoney(value) {
    return formatCents(toCents(value));
  }
  
  // =====================================================
  // SOURCE HELPERS
  // =====================================================
  
  function sourceKey(source) {
    if (!source) {
      return null;
    }
  
    return JSON.stringify([
      source.businessDate ?? null,
      source.sourceType ?? null,
      String(source.outletId ?? ""),
      String(source.vehicleId ?? ""),
      String(source.collectorUserId ?? ""),
    ]);
  }
  
  function expectedAmount(source) {
    return (
      source?.expectedOutstandingAmount ??
      source?.outstandingAmount ??
      null
    );
  }
  
  function formatDate(value) {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      return "—";
    }
  
    const date = new Date(`${value}T00:00:00Z`);
  
    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      return "—";
    }
  
    return date.toLocaleDateString("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }
  
  // =====================================================
  // SETTLEMENT PREVIEW FIELD
  // =====================================================
  
  function PreviewField({
    label,
    cents,
    className = "text-[#17265B]",
  }) {
    return (
      <div className="rounded-xl border border-[#E5EAF5] bg-white p-3">
  
        <p className="text-[11px] text-[#71809C]">
          {label}
        </p>
  
        <p
          className={`mt-2 break-words text-base font-extrabold ${className}`}
        >
          {formatCents(cents)}
        </p>
  
      </div>
    );
  }
  
  // =====================================================
  // INTERNAL MODAL FORM
  //
  // The selected source is a snapshot taken when
  // the Administrator opens the confirmation modal.
  //
  // Polling must not silently change the expected
  // amount while the Administrator enters cash.
  // =====================================================
  
  function SettlementForm({
    source,
    currentSource,
    onClose,
    onConfirm,
    submitting = false,
    disabled = false,
    error = "",
    pendingConfirmation = null,
  }) {
    const dialogId = useId();
  
    const amountInputRef = useRef(null);
  
    const submissionLockRef = useRef(false);
  
    const [receivedAmount, setReceivedAmount] =
      useState(() => {
        try {
          return normalizeMoneyAmount(
            expectedAmount(source)
          );
        } catch {
          return "";
        }
      });
  
    const [finalHandover, setFinalHandover] =
      useState(true);
  
    const [remarks, setRemarks] =
      useState("");
  
    const [physicallyConfirmed, setPhysicallyConfirmed] =
      useState(false);
  
    const [localError, setLocalError] =
      useState("");
  
    const [localSubmitting, setLocalSubmitting] =
      useState(false);
  
    const busy =
      submitting || localSubmitting;
  
    // ===================================================
    // INITIAL FOCUS AND ESCAPE HANDLING
    // ===================================================
  
    useEffect(() => {
      const previousFocus =
        document.activeElement;
  
      amountInputRef.current?.focus();
  
      return () => {
        previousFocus?.focus?.();
      };
    }, []);
  
    useEffect(() => {
      function handleKeyDown(event) {
        if (
          event.key === "Escape" &&
          !busy &&
          !pendingConfirmation
        ) {
          onClose?.();
        }
      }
  
      document.addEventListener(
        "keydown",
        handleKeyDown
      );
  
      return () => {
        document.removeEventListener(
          "keydown",
          handleKeyDown
        );
      };
    }, [
      busy,
      onClose,
      pendingConfirmation,
    ]);
  
    // ===================================================
    // PREVIEW CALCULATIONS
    //
    // Preview only. Nothing is saved here.
    // ===================================================
  
    const expected =
      toCents(expectedAmount(source));
  
    const received =
      toCents(receivedAmount);
  
    const validAmounts =
      expected !== null &&
      expected > 0n &&
      received !== null;
  
    const allocated = validAmounts
      ? received < expected
        ? received
        : expected
      : null;
  
    const outstanding = validAmounts
      ? expected - allocated
      : null;
  
    const shortage = validAmounts
      ? finalHandover
        ? outstanding
        : 0n
      : null;
  
    const excess = validAmounts
      ? received > expected
        ? received - expected
        : 0n
      : null;
  
    const pending = validAmounts
      ? outstanding - shortage
      : null;
  
    const requiresRemarks =
      validAmounts &&
      (
        shortage > 0n ||
        excess > 0n
      );
  
    let previewStatus = "INVALID";
  
    if (validAmounts) {
      if (received === 0n && !finalHandover) {
        previewStatus = "INVALID";
      } else if (excess > 0n) {
        previewStatus = "EXCESS";
      } else if (outstanding === 0n) {
        previewStatus = "SETTLED";
      } else if (finalHandover) {
        previewStatus = "SHORTAGE";
      } else {
        previewStatus = "PARTIALLY_SETTLED";
      }
    }
  
    const statusLabels = {
      INVALID: "Invalid amount",
      SETTLED: "Fully settled",
      SHORTAGE: "Cash shortage",
      EXCESS: "Excess cash",
      PARTIALLY_SETTLED: "Partially settled",
    };
  
    // ===================================================
    // CHECK WHETHER THE ORIGINAL SOURCE HAS CHANGED
    //
    // currentSource is supplied by the main component
    // from the latest successful dashboard response.
    // ===================================================
  
    const latestExpected =
      toCents(
        currentSource?.outstandingAmount ??
        currentSource?.expectedOutstandingAmount
      );
  
    const sourceChanged =
      currentSource === null ||
      (
        currentSource !== undefined &&
        (
          sourceKey(currentSource) !== sourceKey(source) ||
          latestExpected === null ||
          latestExpected !== expected ||
          currentSource.settlementEligible === false ||
          currentSource.reconciliationRequired === true
        )
      );
  
    const invalidSource =
      source.settlementEligible === false ||
      source.reconciliationRequired === true ||
      !["OUTLET", "VEHICLE"].includes(
        source.sourceType
      );
  
    const formLocked =
      busy ||
      disabled ||
      Boolean(pendingConfirmation) ||
      sourceChanged ||
      invalidSource;
  
    const canSubmit =
      !formLocked &&
      validAmounts &&
      previewStatus !== "INVALID" &&
      physicallyConfirmed &&
      remarks.length <= MAX_REMARKS_LENGTH &&
      (
        !requiresRemarks ||
        Boolean(remarks.trim())
      ) &&
      typeof onConfirm === "function";
  
    // ===================================================
    // SET FULL OUTSTANDING AMOUNT
    // ===================================================
  
    function receiveFullAmount() {
      if (formLocked || expected === null) {
        return;
      }
  
      setReceivedAmount(
        centsToDecimal(expected)
      );
  
      setFinalHandover(true);
  
      setPhysicallyConfirmed(false);
  
      setLocalError("");
    }
  
    // ===================================================
    // CONFIRM CASH HANDOVER
    //
    // The parent hook handles:
    //
    // - UUID idempotency.
    // - Financial request submission.
    // - Uncertain response recovery.
    // - Dashboard refresh.
    // ===================================================
  
    async function handleSubmit(event) {
      event.preventDefault();
  
      if (
        !canSubmit ||
        submissionLockRef.current
      ) {
        return;
      }
  
      submissionLockRef.current = true;
  
      setLocalSubmitting(true);
  
      setLocalError("");
  
      try {
        const payload =
          normalizeConfirmSettlementRequest({
            requestKey:
              createSettlementRequestKey(),
  
            businessDate:
              source.businessDate,
  
            sourceType:
              source.sourceType,
  
            outletId:
              source.outletId ?? null,
  
            vehicleId:
              source.vehicleId ?? null,
  
            collectorUserId:
              source.collectorUserId,
  
            expectedOutstandingAmount:
              centsToDecimal(expected),
  
            receivedAmount:
              centsToDecimal(received),
  
            finalHandover,
  
            remarks:
              remarks.trim() || null,
          });
  
        await onConfirm(payload);
  
      } catch (submitError) {
        setLocalError(
          submitError?.message ||
          "Unable to confirm the cash handover."
        );
  
        setPhysicallyConfirmed(false);
  
      } finally {
        submissionLockRef.current = false;
  
        setLocalSubmitting(false);
      }
    }
  
    const SourceIcon =
      source.sourceType === "OUTLET"
        ? Store
        : Truck;
  
    return (
      <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-[#17265B]/60 p-3 backdrop-blur-sm sm:p-6">
  
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby={dialogId}
          className="my-auto flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] bg-white shadow-2xl"
        >
  
          {/* MODAL HEADER */}
  
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAF5] px-5 py-5 sm:px-6">
  
            <div className="flex items-start gap-3">
  
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">
  
                <HandCoins size={25} />
  
              </div>
  
              <div>
  
                <h2
                  id={dialogId}
                  className="text-lg font-extrabold text-[#17265B] sm:text-xl"
                >
                  Confirm Physical Cash Received
                </h2>
  
                <p className="mt-1 text-xs leading-5 text-[#71809C]">
                  Record the actual money handed over
                  to the Administrator.
                </p>
  
              </div>
  
            </div>
  
            <button
              type="button"
              onClick={onClose}
              disabled={
                busy ||
                Boolean(pendingConfirmation)
              }
              aria-label="Close cash settlement"
              className="rounded-xl p-2 text-[#71809C] transition hover:bg-[#EDF1FF] disabled:opacity-40"
            >
  
              <X size={21} />
  
            </button>
  
          </header>
  
          {/* MAIN FORM */}
  
          <form
            onSubmit={handleSubmit}
            className="min-h-0 flex flex-1 flex-col"
          >
  
            <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
  
              {/* SELECTED SOURCE */}
  
              <div className="rounded-2xl border border-[#E5EAF5] bg-[#F7F9FD] p-4">
  
                <div className="flex items-center gap-3">
  
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">
  
                    <SourceIcon size={23} />
  
                  </div>
  
                  <div>
  
                    <h3 className="font-extrabold text-[#17265B]">
  
                      {source.sourceName ||
                        "Cash source"}
  
                    </h3>
  
                    <p className="mt-1 text-xs text-[#71809C]">
  
                      {source.sourceType === "OUTLET"
                        ? "Retail Outlet"
                        : "Delivery Vehicle"}
  
                    </p>
  
                  </div>
  
                </div>
  
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
  
                  <div className="flex items-center gap-2">
  
                    <UserRound
                      size={16}
                      className="text-[#3654FF]"
                    />
  
                    <div>
  
                      <p className="text-[10px] text-[#71809C]">
                        Original Cash Collector
                      </p>
  
                      <p className="mt-1 text-xs font-bold text-[#17265B]">
  
                        {source.collectorName ||
                          "Unknown collector"}
  
                      </p>
  
                      <p className="mt-1 text-[10px] text-[#71809C]">
  
                        {source.collectorRole
                          ?.replaceAll("_", " ") ||
                          ""}
  
                      </p>
  
                    </div>
  
                  </div>
  
                  <div className="flex items-center gap-2">
  
                    <CalendarDays
                      size={16}
                      className="text-[#3654FF]"
                    />
  
                    <div>
  
                      <p className="text-[10px] text-[#71809C]">
                        Original Business Date
                      </p>
  
                      <p className="mt-1 text-xs font-bold text-[#17265B]">
  
                        {formatDate(
                          source.businessDate
                        )}
  
                      </p>
  
                    </div>
  
                  </div>
  
                </div>
  
              </div>
  
              {/* EXPECTED OUTSTANDING CASH */}
  
              <div className="rounded-2xl bg-[#17265B] p-5 text-white">
  
                <p className="text-xs font-semibold text-blue-100">
  
                  Expected Outstanding Cash
  
                </p>
  
                <h3 className="mt-2 text-3xl font-extrabold">
  
                  {formatCents(expected)}
  
                </h3>
  
                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-4">
  
                  <div>
  
                    <p className="text-[11px] text-blue-100">
  
                      Original cash collected
  
                    </p>
  
                    <p className="mt-1 text-sm font-bold">
  
                      {formatMoney(
                        source.expectedCashAmount
                      )}
  
                    </p>
  
                  </div>
  
                  <div>
  
                    <p className="text-[11px] text-blue-100">
  
                      Previously received
  
                    </p>
  
                    <p className="mt-1 text-sm font-bold">
  
                      {formatMoney(
                        source.receivedAmount
                      )}
  
                    </p>
  
                  </div>
  
                </div>
  
              </div>
  
              {/* CHANGED BALANCE WARNING */}
  
              {sourceChanged && (
  
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-800"
                >
  
                  <AlertTriangle
                    size={19}
                    className="shrink-0"
                  />
  
                  The selected cash balance or source
                  eligibility has changed. Close this
                  form and review the updated cash
                  source before confirming.
  
                </div>
  
              )}
  
              {invalidSource && (
  
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700"
                >
  
                  This cash source is not currently
                  eligible for settlement.
  
                </div>
  
              )}
  
              {/* ERROR MESSAGE */}
  
              {(localError || error) && (
  
                <div
                  role="alert"
                  className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs leading-6 text-rose-700"
                >
  
                  <AlertCircle
                    size={18}
                    className="mt-0.5 shrink-0"
                  />
  
                  {localError || error}
  
                </div>
  
              )}
  
              {/* UNCERTAIN FINANCIAL RESPONSE */}
  
              {pendingConfirmation && (
  
                <div
                  role="alert"
                  className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-800"
                >
  
                  <p className="font-bold">
                    Confirmation result is uncertain.
                  </p>
  
                  <p className="mt-1">
                    Do not create another receipt.
                    Use the original-request retry
                    controls in the settlement workspace.
                  </p>
  
                </div>
  
              )}
  
              {/* RECEIVED AMOUNT INPUT */}
  
              <div>
  
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
  
                  <label
                    htmlFor={`${dialogId}-amount`}
                    className="text-xs font-bold text-[#17265B]"
                  >
                    Actual Physical Cash Received
                  </label>
  
                  <button
                    type="button"
                    onClick={receiveFullAmount}
                    disabled={formLocked}
                    className="rounded-lg bg-[#EDF1FF] px-3 py-2 text-[11px] font-bold text-[#3654FF] disabled:opacity-50"
                  >
  
                    Receive Full Amount
  
                  </button>
  
                </div>
  
                <div className="relative">
  
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-bold text-[#71809C]">
  
                    Rs.
  
                  </span>
  
                  <input
                    ref={amountInputRef}
                    id={`${dialogId}-amount`}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={receivedAmount}
                    onChange={(event) => {
                      setReceivedAmount(
                        event.target.value
                      );
  
                      setPhysicallyConfirmed(false);
  
                      setLocalError("");
                    }}
                    disabled={formLocked}
                    placeholder="0.00"
                    maxLength={15}
                    required
                    className={`${INPUT_CLASS} pl-12 text-lg font-bold`}
                  />
  
                </div>
  
                {received === null && (
  
                  <p className="mt-2 text-xs text-rose-600">
  
                    Enter a valid non-negative amount
                    with at most two decimal places.
  
                  </p>
  
                )}
  
              </div>
  
              {/* HANDOVER TYPE */}
  
              <fieldset disabled={formLocked}>
  
                <legend className="mb-3 text-xs font-bold text-[#17265B]">
  
                  Handover Type
  
                </legend>
  
                <div className="grid gap-3 sm:grid-cols-2">
  
                  <label
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      finalHandover
                        ? "border-[#3654FF] bg-[#EDF1FF]"
                        : "border-[#E5EAF5] bg-white"
                    }`}
                  >
  
                    <div className="flex items-center gap-2">
  
                      <input
                        type="radio"
                        name={`${dialogId}-handover`}
                        checked={finalHandover}
                        onChange={() => {
                          setFinalHandover(true);
  
                          setPhysicallyConfirmed(false);
                        }}
                        className="accent-[#3654FF]"
                      />
  
                      <CheckCircle2
                        size={17}
                        className="text-[#3654FF]"
                      />
  
                      <span className="text-xs font-bold text-[#17265B]">
  
                        Final Handover
  
                      </span>
  
                    </div>
  
                    <p className="mt-2 text-[11px] leading-5 text-[#71809C]">
  
                      Any remaining difference will
                      be recorded as a cash shortage.
  
                    </p>
  
                  </label>
  
                  <label
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      !finalHandover
                        ? "border-[#3654FF] bg-[#EDF1FF]"
                        : "border-[#E5EAF5] bg-white"
                    }`}
                  >
  
                    <div className="flex items-center gap-2">
  
                      <input
                        type="radio"
                        name={`${dialogId}-handover`}
                        checked={!finalHandover}
                        onChange={() => {
                          setFinalHandover(false);
  
                          setPhysicallyConfirmed(false);
                        }}
                        className="accent-[#3654FF]"
                      />
  
                      <Clock3
                        size={17}
                        className="text-[#3654FF]"
                      />
  
                      <span className="text-xs font-bold text-[#17265B]">
  
                        Partial Handover
  
                      </span>
  
                    </div>
  
                    <p className="mt-2 text-[11px] leading-5 text-[#71809C]">
  
                      The remaining cash can be
                      received in another settlement.
  
                    </p>
  
                  </label>
  
                </div>
  
              </fieldset>
  
              {/* CALCULATION PREVIEW */}
  
              <div className="rounded-2xl border border-[#E5EAF5] bg-[#F7F9FD] p-4">
  
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
  
                  <h3 className="text-sm font-extrabold text-[#17265B]">
  
                    Settlement Preview
  
                  </h3>
  
                  <span
                    className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${
                      previewStatus === "SETTLED"
                        ? "bg-emerald-100 text-emerald-700"
                        : previewStatus === "SHORTAGE" ||
                          previewStatus === "INVALID"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
  
                    {statusLabels[previewStatus]}
  
                  </span>
  
                </div>
  
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
  
                  <PreviewField
                    label="Cash Received"
                    cents={received}
                    className="text-emerald-700"
                  />
  
                  <PreviewField
                    label="Cash Allocated"
                    cents={allocated}
                  />
  
                  <PreviewField
                    label="Remaining Outstanding"
                    cents={outstanding}
                    className="text-amber-700"
                  />
  
                  <PreviewField
                    label="Pending Balance"
                    cents={pending}
                  />
  
                  <PreviewField
                    label="Cash Shortage"
                    cents={shortage}
                    className="text-rose-600"
                  />
  
                  <PreviewField
                    label="Excess Cash"
                    cents={excess}
                    className="text-teal-700"
                  />
  
                </div>
  
                <p className="mt-3 text-[11px] leading-5 text-[#71809C]">
  
                  Preview of this handover only.
                  The backend verifies final balances
                  before saving the receipt.
  
                </p>
  
              </div>
  
              {/* REMARKS */}
  
              <div>
  
                <label
                  htmlFor={`${dialogId}-remarks`}
                  className="mb-2 block text-xs font-bold text-[#17265B]"
                >
  
                  Settlement Remarks
  
                  {requiresRemarks && (
  
                    <span className="ml-1 text-rose-600">
  
                      * Required
  
                    </span>
  
                  )}
  
                </label>
  
                <textarea
                  id={`${dialogId}-remarks`}
                  rows={4}
                  value={remarks}
                  onChange={(event) =>
                    setRemarks(event.target.value)
                  }
                  maxLength={MAX_REMARKS_LENGTH}
                  required={requiresRemarks}
                  disabled={formLocked}
                  placeholder={
                    requiresRemarks
                      ? "Explain the cash shortage or excess amount..."
                      : "Optional notes about this physical cash handover..."
                  }
                  className={`${INPUT_CLASS} resize-y`}
                />
  
                <div className="mt-2 flex justify-between gap-2">
  
                  <p className="text-[11px] text-[#71809C]">
  
                    {requiresRemarks
                      ? "A discrepancy explanation is required."
                      : "Remarks are optional."}
  
                  </p>
  
                  <p className="text-[11px] text-[#71809C]">
  
                    {remarks.length}/
                    {MAX_REMARKS_LENGTH}
  
                  </p>
  
                </div>
  
              </div>
  
              {/* PHYSICAL CONFIRMATION */}
  
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#DCE4FF] bg-[#EDF1FF] p-4">
  
                <input
                  type="checkbox"
                  checked={physicallyConfirmed}
                  onChange={(event) =>
                    setPhysicallyConfirmed(
                      event.target.checked
                    )
                  }
                  disabled={formLocked}
                  required
                  className="mt-1 h-4 w-4 shrink-0 accent-[#3654FF]"
                />
  
                <div>
  
                  <p className="text-xs font-bold text-[#17265B]">
  
                    I confirm that the physical cash
                    amount entered above is correct.
  
                  </p>
  
                  <p className="mt-2 text-[11px] leading-5 text-[#52638A]">
  
                    I have counted the money received
                    from this collector, or verified
                    that no cash was handed over in
                    the case of a zero-cash final shortage.
  
                  </p>
  
                </div>
  
              </label>
  
              {/* IMPORTANT NOTICE */}
  
              <div className="flex items-start gap-2 text-[11px] leading-5 text-[#71809C]">
  
                <Info
                  size={16}
                  className="mt-0.5 shrink-0 text-[#3654FF]"
                />
  
                This settlement records physical cash
                custody only. It does not create new
                sales, duplicate customer payments
                or modify stock quantities.
  
              </div>
  
            </div>
  
            {/* MODAL FOOTER */}
  
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] bg-white px-5 py-4 sm:px-6">
  
              <span className="inline-flex items-center gap-2 text-[10px] font-medium text-[#71809C]">
  
                <ShieldCheck
                  size={16}
                  className="text-[#3654FF]"
                />
  
                Administrator confirmation
  
              </span>
  
              <div className="flex flex-wrap gap-2">
  
                <button
                  type="button"
                  onClick={onClose}
                  disabled={
                    busy ||
                    Boolean(pendingConfirmation)
                  }
                  className={SECONDARY_BUTTON}
                >
  
                  Cancel
  
                </button>
  
                <button
                  type="submit"
                  disabled={!canSubmit}
                  className={PRIMARY_BUTTON}
                >
  
                  {busy ? (
  
                    <Loader2
                      size={16}
                      className="animate-spin"
                    />
  
                  ) : (
  
                    <HandCoins size={17} />
  
                  )}
  
                  {busy
                    ? "Recording..."
                    : "Confirm Cash Received"}
  
                </button>
  
              </div>
  
            </footer>
  
          </form>
  
        </section>
  
      </div>
    );
  }
  
  // =====================================================
  // MAIN MODAL EXPORT
  //
  // The key ensures a different source opens a fresh
  // form without retaining another collector's values.
  // =====================================================
  
  export default function CashSettlementModal({
    open = true,
  
    source = null,
  
    currentSource,
  
    onClose,
  
    onConfirm,
  
    submitting = false,
  
    disabled = false,
  
    error = "",
  
    pendingConfirmation = null,
  }) {
    if (!open || !source) {
      return null;
    }
  
    return (
      <SettlementForm
        key={sourceKey(source)}
        source={source}
        currentSource={currentSource}
        onClose={onClose}
        onConfirm={onConfirm}
        submitting={submitting}
        disabled={disabled}
        error={error}
        pendingConfirmation={pendingConfirmation}
      />
    );
  }