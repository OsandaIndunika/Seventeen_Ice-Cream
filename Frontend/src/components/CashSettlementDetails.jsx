import {
    useEffect,
    useId,
    useRef,
    useState,
  } from "react";
  
  import {
    X,
    ReceiptText,
    Loader2,
    AlertCircle,
    AlertTriangle,
    ShieldCheck,
    HandCoins,
    Info,
    RefreshCw,
  } from "lucide-react";
  
  import {
    normalizeMoneyAmount,
    normalizeVoidSettlementRequest,
  } from "../services/adminCashSettlementApi";
  
  import {
    ReceiptStatus,
  } from "./CashSettlementHistory";
  
  // =====================================================
  // STYLES
  // =====================================================
  
  const BUTTON_CLASS =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-4 py-3 text-xs font-bold text-[#3654FF] " +
    "transition hover:bg-[#EDF1FF] disabled:cursor-not-allowed " +
    "disabled:opacity-50";
  
  const DANGER_BUTTON =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl bg-rose-600 px-4 py-3 text-xs font-bold " +
    "text-white transition hover:bg-rose-700 " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  const VOIDABLE_STATUSES = [
    "CONFIRMED",
    "SETTLED",
    "PARTIAL",
    "PARTIALLY_SETTLED",
    "SHORTAGE",
    "EXCESS",
  ];
  
  const MAX_REASON_LENGTH = 2000;
  
  // =====================================================
  // HELPERS
  // =====================================================
  
  function formatMoney(value) {
    try {
      const [whole, fraction] =
        normalizeMoneyAmount(value).split(".");
  
      return (
        "Rs. " +
        BigInt(whole).toLocaleString("en-LK") +
        "." +
        fraction
      );
    } catch {
      return "—";
    }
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
  
  function formatTimestamp(value) {
    if (!value) {
      return "—";
    }
  
    const date = new Date(value);
  
    if (!Number.isFinite(date.getTime())) {
      return "—";
    }
  
    return date.toLocaleString("en-GB", {
      timeZone: "Asia/Colombo",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  }
  
  function getStatus(receipt) {
    return String(
      receipt?.status ??
      receipt?.settlementStatus ??
      "UNKNOWN"
    ).toUpperCase();
  }
  
  function getReceiptId(receipt) {
    return (
      receipt?.settlementId ??
      receipt?.id ??
      null
    );
  }
  
  function getSourceName(receipt) {
    return (
      receipt?.sourceName ||
      receipt?.outletName ||
      receipt?.vehicleNumber ||
      (
        receipt?.sourceType === "OUTLET"
          ? `Outlet ${receipt?.outletId ?? "—"}`
          : receipt?.sourceType === "VEHICLE"
            ? `Vehicle ${receipt?.vehicleId ?? "—"}`
            : "Unknown source"
      )
    );
  }
  
  function getCollectorName(receipt) {
    return (
      receipt?.collectorName ||
      receipt?.collectorFullName ||
      receipt?.collectedByName ||
      (
        receipt?.collectorUserId != null
          ? `User ${receipt.collectorUserId}`
          : "—"
      )
    );
  }
  
  // =====================================================
  // EXTRACT DETAILS RESPONSE
  //
  // Supports nested receipt and allocation DTO structures.
  //
  // Does not manufacture missing financial records.
  // =====================================================
  
  export function extractSettlementDetails(response) {
    if (
      !response ||
      typeof response !== "object" ||
      Array.isArray(response)
    ) {
      return {
        receipt: null,
        items: null,
      };
    }
  
    const receipt =
      response.settlement ??
      response.receipt ??
      response.header ??
      response.details ??
      (
        getReceiptId(response) !== null
          ? response
          : null
      );
  
    const items = [
      response.items,
      response.allocations,
      response.settlementItems,
      response.allocationItems,
      response.cashSettlementItems,
      response.collectionItems,
      receipt?.items,
      receipt?.allocations,
    ].find(Array.isArray) ?? null;
  
    return {
      receipt:
        receipt &&
        typeof receipt === "object" &&
        !Array.isArray(receipt)
          ? receipt
          : null,
  
      items,
    };
  }
  
  // =====================================================
  // REUSABLE DETAIL FIELD
  // =====================================================
  
  function DetailField({
    label,
    value,
    className = "text-[#17265B]",
  }) {
    return (
      <div className="min-w-0 rounded-xl border border-[#E5EAF5] bg-white p-3.5">
  
        <p className="text-[10px] font-semibold uppercase tracking-wide text-[#71809C]">
  
          {label}
  
        </p>
  
        <p className={`mt-2 whitespace-pre-wrap break-words text-sm font-bold ${className}`}>
  
          {value === null ||
          value === undefined ||
          value === ""
            ? "—"
            : String(value)}
  
        </p>
  
      </div>
    );
  }
  
  // =====================================================
  // ORIGINAL COLLECTION ALLOCATION TABLE
  // =====================================================
  
  function SettlementItemsTable({
    items,
    isVoided,
  }) {
    const validItems =
      Array.isArray(items) &&
      items.every(
        (item) =>
          item &&
          typeof item === "object" &&
          !Array.isArray(item)
      );
  
    return (
      <section className="overflow-hidden rounded-2xl border border-[#E5EAF5]">
  
        <div className="border-b border-[#E5EAF5] bg-[#F7F9FD] p-4">
  
          <h3 className="text-sm font-extrabold text-[#17265B]">
  
            Original Cash Collection Allocations
  
          </h3>
  
          <p className="mt-1 text-xs leading-5 text-[#71809C]">
  
            {isVoided
              ? "Historical allocation items retained for audit. These allocations are no longer active."
              : "Original customer cash transactions matched to this physical handover."}
  
          </p>
  
        </div>
  
        {!validItems ? (
  
          <div className="flex items-start gap-2 p-5 text-xs leading-6 text-amber-700">
  
            <AlertCircle
              size={18}
              className="mt-0.5 shrink-0"
            />
  
            Original allocation information is unavailable.
  
          </div>
  
        ) : items.length === 0 ? (
  
          <div className="p-6 text-center">
  
            <p className="text-sm font-bold text-[#17265B]">
  
              No allocation items
  
            </p>
  
            <p className="mt-2 text-xs leading-5 text-[#71809C]">
  
              This receipt has no recorded allocation items.
              A zero-cash shortage receipt may legitimately
              contain no allocations.
  
            </p>
  
          </div>
  
        ) : (
  
          <div className="overflow-x-auto">
  
            <table className="w-full min-w-[950px] border-collapse text-left">
  
              <thead className="bg-[#F7F9FD]">
  
                <tr className="border-b border-[#E5EAF5] text-[10px] font-bold uppercase tracking-wide text-[#71809C]">
  
                  <th className="px-4 py-3">
                    Collection Source
                  </th>
  
                  <th className="px-4 py-3">
                    Original Collection ID
                  </th>
  
                  <th className="px-4 py-3">
                    Reference Type
                  </th>
  
                  <th className="px-4 py-3">
                    Reference ID
                  </th>
  
                  <th className="px-4 py-3 text-right">
                    Original Cash
                  </th>
  
                  <th className="px-4 py-3 text-right">
                    Allocated Cash
                  </th>
  
                  <th className="px-4 py-3">
                    Original Collection Time
                  </th>
  
                </tr>
  
              </thead>
  
              <tbody>
  
                {items.map((item, index) => {
  
                  const type = String(
                    item.collectionSourceType ??
                    item.sourceType ??
                    ""
                  ).toUpperCase();
  
                  const collectionId =
                    item.outletSaleId ??
                    item.vehicleCashCollectionId ??
                    item.collectionId ??
                    null;
  
                  const referenceType =
                    item.referenceType ??
                    item.collectionReferenceType ??
                    (
                      item.outletSaleId != null
                        ? "OUTLET_SALE"
                        : "—"
                    );
  
                  const referenceId =
                    item.referenceId ??
                    item.collectionReferenceId ??
                    item.outletSaleId ??
                    null;
  
                  return (
                    <tr
                      key={`${item.itemId ?? item.id ?? collectionId ?? "item"}-${index}`}
                      className="border-b border-[#E5EAF5] text-xs last:border-b-0"
                    >
  
                      <td className="px-4 py-4 font-semibold text-[#17265B]">
  
                        {type || "—"}
  
                      </td>
  
                      <td className="px-4 py-4 text-[#17265B]">
  
                        {collectionId ?? "—"}
  
                      </td>
  
                      <td className="px-4 py-4 font-medium text-[#71809C]">
  
                        {referenceType}
  
                      </td>
  
                      <td className="px-4 py-4 text-[#17265B]">
  
                        {referenceId ?? "—"}
  
                      </td>
  
                      <td className="whitespace-nowrap px-4 py-4 text-right font-bold text-[#17265B]">
  
                        {formatMoney(
                          item.originalCollectionAmount ??
                          item.collectionAmount
                        )}
  
                      </td>
  
                      <td className={`whitespace-nowrap px-4 py-4 text-right font-bold ${
                        isVoided
                          ? "text-slate-500"
                          : "text-emerald-700"
                      }`}>
  
                        {formatMoney(
                          item.allocatedAmount
                        )}
  
                      </td>
  
                      <td className="px-4 py-4 text-[#71809C]">
  
                        {formatTimestamp(
                          item.originalCollectedAt ??
                          item.originalCollectionTime ??
                          item.collectedAt ??
                          item.collectionTimestamp
                        )}
  
                      </td>
  
                    </tr>
                  );
                })}
  
              </tbody>
  
            </table>
  
          </div>
  
        )}
  
      </section>
    );
  }
  
  // =====================================================
  // SETTLEMENT DETAILS DIALOG
  //
  // Data retrieval is delegated to the parent hook's
  // loadSettlementDetails function.
  //
  // All financial reversals are delegated through
  // onVoid(settlementId, payload).
  // =====================================================
  
  function SettlementDetailsDialog({
    settlementId,
    onClose,
    loadSettlementDetails,
    onVoid,
    voiding = false,
    canMutate = false,
    hasUnresolvedMutation = false,
    initialVoidMode = false,
    onReceiptLoaded,
  }) {
    const dialogId = useId();
  
    const closeButtonRef = useRef(null);
  
    const mountedRef = useRef(false);
  
    const submitLockRef = useRef(false);
  
    const loadedCallbackRef =
      useRef(onReceiptLoaded);
  
    const [response, setResponse] =
      useState(null);
  
    const [loading, setLoading] =
      useState(true);
  
    const [loadError, setLoadError] =
      useState("");
  
    const [actionError, setActionError] =
      useState("");
  
    const [successMessage, setSuccessMessage] =
      useState("");
  
    const [reloadVersion, setReloadVersion] =
      useState(0);
  
    const [voidMode, setVoidMode] =
      useState(initialVoidMode);
  
    const [voidReason, setVoidReason] =
      useState("");
  
    const [voidConfirmed, setVoidConfirmed] =
      useState(false);
  
    const [localVoiding, setLocalVoiding] =
      useState(false);
  
    const busy = voiding || localVoiding;
  
    useEffect(() => {
      loadedCallbackRef.current =
        onReceiptLoaded;
    }, [onReceiptLoaded]);
  
    // ===================================================
    // LIFECYCLE AND KEYBOARD HANDLING
    // ===================================================
  
    useEffect(() => {
      mountedRef.current = true;
  
      const previousFocus =
        document.activeElement;
  
      closeButtonRef.current?.focus();
  
      return () => {
        mountedRef.current = false;
  
        previousFocus?.focus?.();
      };
    }, []);
  
    useEffect(() => {
      function handleKeyDown(event) {
        if (
          event.key === "Escape" &&
          !busy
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
    }, [busy, onClose]);
  
    // ===================================================
    // RETRIEVE SAVED RECEIPT
    // ===================================================
  
    useEffect(() => {
      const controller = new AbortController();
  
      let active = true;
  
      setLoading(true);
  
      setLoadError("");
  
      // Never leave an older receipt available for a
      // financial reversal after a failed refresh.
      setResponse(null);
  
      async function load() {
        try {
          if (
            typeof loadSettlementDetails !== "function"
          ) {
            throw new Error(
              "Settlement details loader is unavailable."
            );
          }
  
          const result =
            await loadSettlementDetails(
              settlementId,
              {
                signal: controller.signal,
              }
            );
  
          if (
            !active ||
            controller.signal.aborted
          ) {
            return;
          }
  
          const { receipt } =
            extractSettlementDetails(result);
  
          if (
            !receipt ||
            String(getReceiptId(receipt)) !==
              String(settlementId)
          ) {
            throw new Error(
              "The backend returned an invalid or mismatched settlement receipt."
            );
          }
  
          setResponse(result);
  
          loadedCallbackRef.current?.(
            result,
            receipt
          );
  
        } catch (error) {
          if (
            !active ||
            controller.signal.aborted ||
            error?.name === "AbortError"
          ) {
            return;
          }
  
          setResponse(null);
  
          setLoadError(
            error?.message ||
            "Unable to retrieve settlement details."
          );
  
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      }
  
      void load();
  
      return () => {
        active = false;
  
        controller.abort();
      };
    }, [
      settlementId,
      loadSettlementDetails,
      reloadVersion,
    ]);
  
    const {
      receipt,
      items,
    } = extractSettlementDetails(response);
  
    const status = getStatus(receipt);
  
    const isVoided = status === "VOIDED";
  
    // ===================================================
    // VOID PERMISSION
    //
    // Backend authorization and receipt validation
    // remain authoritative.
    // ===================================================
  
    const allowVoid =
      Boolean(receipt) &&
      VOIDABLE_STATUSES.includes(status) &&
      receipt.canVoid !== false &&
      !loading &&
      !loadError &&
      !busy &&
      canMutate &&
      !hasUnresolvedMutation &&
      typeof onVoid === "function";
  
    const canSubmitVoid =
      allowVoid &&
      voidMode &&
      Boolean(voidReason.trim()) &&
      voidReason.length <= MAX_REASON_LENGTH &&
      voidConfirmed;
  
    function refreshDetails() {
      if (busy) {
        return;
      }
  
      setVoidConfirmed(false);
  
      setReloadVersion(
        (version) => version + 1
      );
    }
  
    // ===================================================
    // SUBMIT AUDITED VOID OPERATION
    // ===================================================
  
    async function handleVoid(event) {
      event.preventDefault();
  
      if (
        !canSubmitVoid ||
        submitLockRef.current
      ) {
        return;
      }
  
      submitLockRef.current = true;
  
      setLocalVoiding(true);
  
      setActionError("");
  
      setSuccessMessage("");
  
      try {
        const payload =
          normalizeVoidSettlementRequest({
            reason: voidReason.trim(),
          });
  
        await onVoid(
          settlementId,
          payload
        );
  
        if (!mountedRef.current) {
          return;
        }
  
        setVoidMode(false);
  
        setVoidReason("");
  
        setVoidConfirmed(false);
  
        setSuccessMessage(
          "The reversal request completed. Reloading the saved receipt status."
        );
  
        setReloadVersion(
          (version) => version + 1
        );
  
      } catch (error) {
        if (!mountedRef.current) {
          return;
        }
  
        setActionError(
          error?.message ||
          "Unable to verify the receipt reversal."
        );
  
        setVoidConfirmed(false);
  
        // Retrieve the actual saved status after a
        // rejected or uncertain reversal.
        setReloadVersion(
          (version) => version + 1
        );
  
      } finally {
        submitLockRef.current = false;
  
        if (mountedRef.current) {
          setLocalVoiding(false);
        }
      }
    }
  
    const receivedByName =
      receipt?.receivedByName ??
      receipt?.receivedByFullName ??
      receipt?.adminName ??
      receipt?.administratorName ??
      receipt?.receivedBy ??
      "—";
  
    const voidedByName =
      receipt?.voidedByName ??
      receipt?.voidedByFullName ??
      receipt?.voidedBy ??
      "—";
  
    return (
      <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-[#17265B]/60 p-3 backdrop-blur-sm sm:p-6">
  
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby={dialogId}
          className="my-auto flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] bg-white shadow-2xl"
        >
  
          {/* HEADER */}
  
          <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5EAF5] p-5 sm:p-6">
  
            <div className="flex items-start gap-3">
  
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">
  
                <ReceiptText size={25} />
  
              </div>
  
              <div>
  
                <h2
                  id={dialogId}
                  className="text-lg font-extrabold text-[#17265B] sm:text-xl"
                >
  
                  Cash Settlement Receipt
  
                </h2>
  
                <p className="mt-1 text-xs text-[#71809C]">
  
                  {receipt?.settlementNumber ||
                    `Settlement ID: ${settlementId}`}
  
                </p>
  
              </div>
  
            </div>
  
            <button
              ref={closeButtonRef}
              type="button"
              disabled={busy}
              onClick={onClose}
              aria-label="Close settlement details"
              className="rounded-xl p-2 text-[#71809C] hover:bg-[#EDF1FF] disabled:opacity-50"
            >
  
              <X size={21} />
  
            </button>
  
          </header>
  
          {/* BODY */}
  
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
  
            {actionError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs leading-6 text-rose-700"
              >
  
                <AlertCircle
                  size={18}
                  className="mt-0.5 shrink-0"
                />
  
                {actionError}
  
              </div>
            )}
  
            {successMessage && (
              <div
                role="status"
                className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs leading-6 text-emerald-700"
              >
  
                {successMessage}
  
              </div>
            )}
  
            {hasUnresolvedMutation && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-800"
              >
  
                <AlertTriangle
                  size={18}
                  className="mt-0.5 shrink-0"
                />
  
                A previous financial operation remains
                unresolved. Review the saved receipt
                and use the recovery controls in the
                settlement workspace before making
                another financial change.
  
              </div>
            )}
  
            {loading ? (
  
              <div className="flex min-h-[230px] flex-col items-center justify-center gap-3">
  
                <Loader2
                  size={32}
                  className="animate-spin text-[#3654FF]"
                />
  
                <p className="text-sm font-semibold text-[#71809C]">
  
                  Loading saved settlement receipt...
  
                </p>
  
              </div>
  
            ) : loadError || !receipt ? (
  
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
  
                <AlertCircle
                  size={32}
                  className="mx-auto text-rose-600"
                />
  
                <h3 className="mt-3 font-extrabold text-rose-700">
  
                  Receipt Unavailable
  
                </h3>
  
                <p className="mt-2 text-xs leading-6 text-rose-700">
  
                  {loadError ||
                    "No valid receipt was retrieved."}
  
                </p>
  
                <button
                  type="button"
                  onClick={refreshDetails}
                  disabled={busy}
                  className={`${BUTTON_CLASS} mt-4`}
                >
  
                  <RefreshCw size={15} />
  
                  Try Again
  
                </button>
  
              </div>
  
            ) : (
  
              <>
  
                {/* VOIDED RECEIPT NOTICE */}
  
                {isVoided && (
                  <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
  
                    <AlertTriangle
                      size={22}
                      className="mt-0.5 shrink-0 text-amber-700"
                    />
  
                    <div>
  
                      <h3 className="text-sm font-extrabold text-amber-800">
  
                        This Receipt Has Been Voided
  
                      </h3>
  
                      <p className="mt-2 text-xs leading-6 text-amber-800">
  
                        Original receipt amounts and
                        allocation items remain visible
                        for auditing. They are not active
                        settlement amounts.
  
                      </p>
  
                    </div>
  
                  </div>
                )}
  
                {/* RECEIPT OVERVIEW */}
  
                <div className="rounded-2xl bg-[#17265B] p-5 text-white">
  
                  <div className="flex flex-wrap items-start justify-between gap-4">
  
                    <div>
  
                      <div className="flex items-center gap-2 text-xs text-blue-100">
  
                        <HandCoins size={17} />
  
                        Recorded Physical Cash Handover
  
                      </div>
  
                      <h3 className="mt-3 text-3xl font-extrabold">
  
                        {formatMoney(
                          receipt.receivedAmount
                        )}
  
                      </h3>
  
                      <p className="mt-2 text-xs text-blue-100">
  
                        {getSourceName(receipt)}
  
                      </p>
  
                    </div>
  
                    <ReceiptStatus status={status} />
  
                  </div>
  
                  <div className="mt-5 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-3">
  
                    <div>
  
                      <p className="text-[11px] text-blue-100">
  
                        Receipt Number
  
                      </p>
  
                      <p className="mt-1 break-words text-sm font-bold">
  
                        {receipt.settlementNumber || "—"}
  
                      </p>
  
                    </div>
  
                    <div>
  
                      <p className="text-[11px] text-blue-100">
  
                        Original Business Date
  
                      </p>
  
                      <p className="mt-1 text-sm font-bold">
  
                        {formatDate(
                          receipt.businessDate
                        )}
  
                      </p>
  
                    </div>
  
                    <div>
  
                      <p className="text-[11px] text-blue-100">
  
                        Physical Receipt Time
  
                      </p>
  
                      <p className="mt-1 text-xs font-bold">
  
                        {formatTimestamp(
                          receipt.receivedAt
                        )}
  
                      </p>
  
                    </div>
  
                  </div>
  
                </div>
  
                {/* FINANCIAL DETAILS */}
  
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
  
                  <DetailField
                    label="Expected Outstanding"
                    value={formatMoney(
                      receipt.expectedAmount ??
                      receipt.expectedOutstandingAmount
                    )}
                  />
  
                  <DetailField
                    label="Physical Cash Received"
                    value={formatMoney(
                      receipt.receivedAmount
                    )}
                    className="text-emerald-700"
                  />
  
                  <DetailField
                    label="Allocated Cash"
                    value={formatMoney(
                      receipt.allocatedAmount
                    )}
                  />
  
                  <DetailField
                    label="Receipt Shortage"
                    value={formatMoney(
                      receipt.shortageAmount
                    )}
                    className="text-rose-600"
                  />
  
                  <DetailField
                    label="Receipt Excess"
                    value={formatMoney(
                      receipt.excessAmount
                    )}
                    className="text-amber-700"
                  />
  
                  <DetailField
                    label="Handover Type"
                    value={
                      receipt.finalHandover === true
                        ? "Final Handover"
                        : receipt.finalHandover === false
                          ? "Partial Handover"
                          : "—"
                    }
                  />
  
                </div>
  
                {/* AUDIT INFORMATION */}
  
                <section className="rounded-2xl border border-[#E5EAF5] bg-[#F7F9FD] p-4">
  
                  <h3 className="mb-4 text-sm font-extrabold text-[#17265B]">
  
                    Collector and Administrator Information
  
                  </h3>
  
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
  
                    <DetailField
                      label="Source Type"
                      value={receipt.sourceType}
                    />
  
                    <DetailField
                      label="Source Name"
                      value={getSourceName(receipt)}
                    />
  
                    <DetailField
                      label="Original Cash Collector"
                      value={getCollectorName(receipt)}
                    />
  
                    <DetailField
                      label="Collector User ID"
                      value={receipt.collectorUserId}
                    />
  
                    <DetailField
                      label="Collector Role"
                      value={
                        String(
                          receipt.collectorRole ?? ""
                        ).replaceAll("_", " ") || "—"
                      }
                    />
  
                    <DetailField
                      label="Received By Administrator"
                      value={receivedByName}
                    />
  
                    <DetailField
                      label="Administrator User ID"
                      value={
                        receipt.receivedByUserId ??
                        receipt.receivedBy ??
                        receipt.adminUserId
                      }
                    />
  
                    <DetailField
                      label="Received At"
                      value={formatTimestamp(
                        receipt.receivedAt
                      )}
                    />
  
                    <DetailField
                      label="Receipt Status"
                      value={status.replaceAll("_", " ")}
                    />
  
                  </div>
  
                  <div className="mt-3">
  
                    <DetailField
                      label="Original Request UUID"
                      value={receipt.requestKey}
                    />
  
                  </div>
  
                  <div className="mt-3">
  
                    <DetailField
                      label="Settlement Remarks"
                      value={
                        receipt.remarks ||
                        "No remarks recorded."
                      }
                    />
  
                  </div>
  
                </section>
  
                {/* ALLOCATION ITEMS */}
  
                <SettlementItemsTable
                  items={items}
                  isVoided={isVoided}
                />
  
                {/* VOID AUDIT RECORD */}
  
                {isVoided && (
                  <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
  
                    <h3 className="mb-4 text-sm font-extrabold text-rose-700">
  
                      Settlement Reversal Information
  
                    </h3>
  
                    <div className="grid gap-3 sm:grid-cols-2">
  
                      <DetailField
                        label="Voided By"
                        value={voidedByName}
                      />
  
                      <DetailField
                        label="Voided At"
                        value={formatTimestamp(
                          receipt.voidedAt ??
                          receipt.reversedAt
                        )}
                      />
  
                    </div>
  
                    <div className="mt-3">
  
                      <DetailField
                        label="Reversal Reason"
                        value={
                          receipt.voidReason ??
                          receipt.voidedReason ??
                          receipt.reversalReason
                        }
                      />
  
                    </div>
  
                  </section>
                )}
  
                {/* VOID CONFIRMATION FORM */}
  
                {voidMode && !isVoided && (
                  <form
                    onSubmit={handleVoid}
                    className="space-y-4 rounded-2xl border border-rose-200 bg-rose-50 p-5"
                  >
  
                    <div className="flex items-start gap-3">
  
                      <AlertTriangle
                        size={22}
                        className="mt-0.5 shrink-0 text-rose-600"
                      />
  
                      <div>
  
                        <h3 className="text-sm font-extrabold text-rose-700">
  
                          Void Incorrect Settlement Receipt
  
                        </h3>
  
                        <p className="mt-2 text-xs leading-6 text-rose-700">
  
                          This operation reverses the
                          settlement's accounting effect
                          and releases its active cash
                          allocations. It does not return
                          physical money or reverse original
                          customer payments.
  
                        </p>
  
                      </div>
  
                    </div>
  
                    <div>
  
                      <label
                        htmlFor={`${dialogId}-void-reason`}
                        className="mb-2 block text-xs font-bold text-rose-700"
                      >
  
                        Reversal Reason (Required)
  
                      </label>
  
                      <textarea
                        id={`${dialogId}-void-reason`}
                        rows={4}
                        required
                        maxLength={MAX_REASON_LENGTH}
                        value={voidReason}
                        disabled={!allowVoid}
                        onChange={(event) => {
                          setVoidReason(
                            event.target.value
                          );
  
                          setVoidConfirmed(false);
                        }}
                        placeholder="Explain why this cash settlement receipt must be reversed..."
                        className="w-full rounded-xl border border-rose-200 bg-white px-4 py-3 text-sm text-[#17265B] outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100 disabled:opacity-50"
                      />
  
                      <p className="mt-1 text-right text-[10px] text-rose-600">
  
                        {voidReason.length}/{MAX_REASON_LENGTH}
  
                      </p>
  
                    </div>
  
                    <label className="flex items-start gap-3 rounded-xl border border-rose-200 bg-white p-4">
  
                      <input
                        type="checkbox"
                        required
                        checked={voidConfirmed}
                        disabled={!allowVoid}
                        onChange={(event) =>
                          setVoidConfirmed(
                            event.target.checked
                          )
                        }
                        className="mt-0.5 h-4 w-4 shrink-0 accent-rose-600"
                      />
  
                      <span className="text-xs font-semibold leading-6 text-rose-700">
  
                        I have reviewed this receipt
                        and confirm that its settlement
                        accounting record must be voided.
  
                      </span>
  
                    </label>
  
                    <div className="flex flex-wrap justify-end gap-2">
  
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setVoidMode(false);
  
                          setVoidReason("");
  
                          setVoidConfirmed(false);
                        }}
                        className={BUTTON_CLASS}
                      >
  
                        Cancel Reversal
  
                      </button>
  
                      <button
                        type="submit"
                        disabled={!canSubmitVoid}
                        className={DANGER_BUTTON}
                      >
  
                        {busy ? (
  
                          <Loader2
                            size={16}
                            className="animate-spin"
                          />
  
                        ) : (
  
                          <AlertTriangle size={16} />
  
                        )}
  
                        {busy
                          ? "Processing..."
                          : "Confirm Void Receipt"}
  
                      </button>
  
                    </div>
  
                  </form>
                )}
  
                {/* ACCOUNTING NOTICE */}
  
                <div className="flex items-start gap-2 text-xs leading-6 text-[#71809C]">
  
                  <Info
                    size={17}
                    className="mt-0.5 shrink-0 text-[#3654FF]"
                  />
  
                  This receipt is a cash custody record,
                  not a new customer invoice. Historical
                  receipt shortage amounts may differ
                  from the source's current unresolved
                  shortage after later handovers.
  
                </div>
  
              </>
  
            )}
  
          </div>
  
          {/* FOOTER */}
  
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] p-5">
  
            <span className="inline-flex items-center gap-2 text-[11px] font-medium text-[#71809C]">
  
              <ShieldCheck
                size={17}
                className="text-[#3654FF]"
              />
  
              Administrator Audit Record
  
            </span>
  
            <div className="flex flex-wrap gap-2">
  
              <button
                type="button"
                disabled={loading || busy}
                onClick={refreshDetails}
                className={BUTTON_CLASS}
              >
  
                <RefreshCw size={15} />
  
                Refresh
  
              </button>
  
              {allowVoid && !voidMode && (
                <button
                  type="button"
                  onClick={() => setVoidMode(true)}
                  className={DANGER_BUTTON}
                >
  
                  <AlertTriangle size={15} />
  
                  Void Receipt
  
                </button>
              )}
  
              <button
                type="button"
                disabled={busy}
                onClick={onClose}
                className={BUTTON_CLASS}
              >
  
                Close
  
              </button>
  
            </div>
  
          </footer>
  
        </section>
  
      </div>
    );
  }
  
  // =====================================================
  // DEFAULT EXPORT
  // =====================================================
  
  export default function CashSettlementDetails({
    open = true,
  
    settlementId = null,
  
    ...props
  }) {
    if (
      !open ||
      settlementId === null ||
      settlementId === undefined
    ) {
      return null;
    }
  
    return (
      <SettlementDetailsDialog
        key={String(settlementId)}
        settlementId={settlementId}
        {...props}
      />
    );
  }