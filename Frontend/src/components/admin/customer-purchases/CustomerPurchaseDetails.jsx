import {
    ArrowLeft,
    ReceiptText,
    Store,
    Phone,
    MapPin,
    CalendarDays,
    Wallet,
    Package,
    Boxes,
    Truck,
    Loader2,
    AlertCircle,
    CheckCircle2,
    Info,
    RefreshCw,
  } from "lucide-react";
  
  import {
    formatPurchaseMoney,
    formatPurchaseQuantity,
    formatPurchaseDateTime,
    purchaseValue,
    purchaseStatusLabel,
    purchaseStatusClass,
    purchaseSourceLabel,
    purchaseSourceClass,
  } from "../../../services/adminCustomerPurchaseApi";
  
  // =====================================================
  // TABLE STYLES
  // =====================================================
  
  const headingClass =
    "whitespace-nowrap px-4 py-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
  
  const cellClass =
    "px-4 py-4 align-top text-sm text-slate-700";
  
  // =====================================================
  // PURCHASE INFORMATION FIELD
  // =====================================================
  
  function InformationField({
    label,
    value,
    icon: Icon,
    children,
  }) {
    return (
      <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4">
  
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
  
          {Icon && (
            <Icon
              size={15}
              className="shrink-0 text-slate-400"
            />
          )}
  
          {label}
  
        </div>
  
        {children ? (
          <div className="mt-2">
            {children}
          </div>
        ) : (
          <p className="mt-2 break-words text-sm font-semibold text-slate-900">
            {purchaseValue(value)}
          </p>
        )}
  
      </div>
    );
  }
  
  // =====================================================
  // STATUS BADGE
  // =====================================================
  
  function StatusBadge({ status }) {
    return (
      <span
        className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${purchaseStatusClass(
          status
        )}`}
      >
        {purchaseStatusLabel(status)}
      </span>
    );
  }
  
  // =====================================================
  // BATCH TRACEABILITY STATUS
  // =====================================================
  
  function BatchTraceabilityBadge({ status }) {
    switch (status) {
      case "COMPLETE":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
  
            <CheckCircle2 size={13} />
  
            Complete
  
          </span>
        );
  
      case "PARTIAL":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
  
            <AlertCircle size={13} />
  
            Partial
  
          </span>
        );
  
      case "INCONSISTENT":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
  
            <AlertCircle size={13} />
  
            Inconsistent
  
          </span>
        );
  
      case "NOT_RECORDED":
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
  
            <Info size={13} />
  
            Not Recorded
  
          </span>
        );
  
      default:
        return (
          <span className="inline-flex rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
            {purchaseStatusLabel(status)}
          </span>
        );
    }
  }
  
  // =====================================================
  // BATCH ALLOCATIONS FOR ONE PURCHASE ITEM
  //
  // Display original saved allocations only.
  // Never infer historical allocations from current stock.
  // Never convert a batch number into a numeric value.
  // =====================================================
  
  function ItemBatchAllocations({ item }) {
    const allocations = Array.isArray(
      item.batchAllocations
    )
      ? item.batchAllocations
      : [];
  
    return (
      <div className="min-w-[210px] space-y-2.5">
  
        {allocations.length > 0 ? (
          <>
  
            {allocations.map(
              (allocation, index) => (
                <div
                  key={
                    allocation.allocationId ??
                    `${item.itemId}:${index}`
                  }
                  className="rounded-lg border border-blue-100 bg-blue-50/60 p-2.5"
                >
  
                  <div className="flex flex-wrap items-center justify-between gap-2">
  
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
  
                      <Boxes size={14} />
  
                      Batch:{" "}
                      {purchaseValue(
                        allocation.batchNumber
                      )}
  
                    </span>
  
                    <span className="font-semibold text-slate-800">
  
                      {formatPurchaseQuantity(
                        allocation.quantity
                      )}
  
                      {allocation.quantity != null &&
                        " units"}
  
                    </span>
  
                  </div>
  
                  {allocation.vehicleBatchStockId !=
                    null && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Vehicle batch stock ID:{" "}
                      {
                        allocation.vehicleBatchStockId
                      }
                    </p>
                  )}
  
                </div>
              )
            )}
  
          </>
        ) : item.batchNumber != null &&
          String(item.batchNumber).trim() !== "" ? (
  
          <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-2.5">
  
            <p className="text-xs font-semibold text-blue-700">
              Recorded batch:{" "}
              {purchaseValue(item.batchNumber)}
            </p>
  
            <p className="mt-1 text-[11px] text-slate-500">
              Individual allocation quantities are unavailable.
            </p>
  
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
  
            <p className="text-xs font-medium text-slate-600">
              No historical batch recorded
            </p>
  
          </div>
        )}
  
        {/* ALLOCATION COVERAGE */}
  
        <div className="space-y-1 text-xs text-slate-500">
  
          {item.allocatedQuantity != null && (
            <div className="flex justify-between gap-3">
  
              <span>Recorded allocation:</span>
  
              <span className="font-semibold text-slate-700">
                {formatPurchaseQuantity(
                  item.allocatedQuantity
                )}
              </span>
  
            </div>
          )}
  
          {item.unallocatedQuantity != null && (
            <div className="flex justify-between gap-3">
  
              <span>Without recorded allocation:</span>
  
              <span className="font-semibold text-slate-700">
                {formatPurchaseQuantity(
                  item.unallocatedQuantity
                )}
              </span>
  
            </div>
          )}
  
        </div>
  
        <BatchTraceabilityBadge
          status={item.batchTraceabilityStatus}
        />
  
        {item.batchTraceabilityMessage && (
          <p className="max-w-64 break-words text-xs leading-relaxed text-slate-500">
            {item.batchTraceabilityMessage}
          </p>
        )}
  
      </div>
    );
  }
  
  // =====================================================
  // WHOLESALE VEHICLE STOCK DEDUCTION INFORMATION
  //
  // A saved deduction record does not identify which
  // individual production batches were supplied.
  //
  // It also does not independently establish that
  // the order was delivered or payment was collected.
  // =====================================================
  
  function StockDeductionInformation({ header }) {
    if (header.sourceType !== "WHOLESALE") {
      return null;
    }
  
    return (
      <section className="mt-6 rounded-xl border border-slate-200 p-4">
  
        <div className="flex items-center gap-2">
  
          <Truck
            size={20}
            className="text-[#3654FF]"
          />
  
          <h3 className="font-semibold text-slate-900">
            Wholesale Vehicle Stock Information
          </h3>
  
        </div>
  
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
  
          <InformationField label="Stock Deduction Record">
  
            {header.stockDeducted === true ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
  
                <CheckCircle2 size={14} />
  
                Recorded
  
              </span>
            ) : header.stockDeducted === false ? (
              <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
                No deduction record found
              </span>
            ) : (
              <span className="text-sm text-slate-500">
                Not recorded
              </span>
            )}
  
          </InformationField>
  
          <InformationField
            label="Deduction Date"
            value={formatPurchaseDateTime(
              header.stockDeductedAt
            )}
            icon={CalendarDays}
          />
  
          <InformationField
            label="Recorded Delivery Status"
          >
  
            <StatusBadge
              status={header.deliveryStatus}
            />
  
          </InformationField>
  
        </div>
  
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-xs leading-relaxed text-blue-800">
  
          <Info
            size={17}
            className="mt-0.5 shrink-0"
          />
  
          <p>
            A recorded vehicle stock deduction confirms that
            a deduction record exists for this order. It does
            not independently confirm delivery, payment or
            the individual production batches supplied.
          </p>
  
        </div>
  
      </section>
    );
  }
  
  // =====================================================
  // CUSTOMER PURCHASE DETAILS
  // =====================================================
  
  export default function CustomerPurchaseDetails({
    selectedPurchase,
    details,
    loading = false,
    error = "",
    onBack,
    onRetry,
  }) {
    const header = details?.header;
  
    const items = Array.isArray(details?.items)
      ? details.items
      : [];
  
    const sourceType =
      header?.sourceType ||
      selectedPurchase?.sourceType;
  
    const isWholesale =
      sourceType === "WHOLESALE";
  
    const incompleteTraceability = items.some(
      (item) =>
        item.batchTraceabilityStatus !==
        "COMPLETE"
    );
  
    return (
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
  
        {/* ============================================= */}
        {/* NAVIGATION */}
        {/* ============================================= */}
  
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
  
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
  
            <ArrowLeft size={17} />
  
            Back to Purchase History
  
          </button>
  
          <span
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${purchaseSourceClass(
              sourceType
            )}`}
          >
            {purchaseSourceLabel(sourceType)}
          </span>
  
        </div>
  
        {/* ============================================= */}
        {/* LOADING */}
        {/* ============================================= */}
  
        {loading ? (
          <div
            role="status"
            className="flex min-h-64 flex-col items-center justify-center gap-3 p-6"
          >
  
            <Loader2
              size={30}
              className="animate-spin text-[#3654FF]"
            />
  
            <p className="text-sm text-slate-500">
              Loading original purchase details...
            </p>
  
          </div>
        ) : error ? (
  
          /* =========================================== */
          /* ERROR */
          /* =========================================== */
  
          <div
            role="alert"
            className="m-5 rounded-xl border border-red-200 bg-red-50 p-5"
          >
  
            <div className="flex items-start gap-3">
  
              <AlertCircle
                size={22}
                className="shrink-0 text-red-600"
              />
  
              <div>
  
                <p className="font-semibold text-red-800">
                  Unable to load purchase details
                </p>
  
                <p className="mt-1 text-sm text-red-700">
                  {error}
                </p>
  
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-100 px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-200"
                >
  
                  <RefreshCw size={15} />
  
                  Try Again
  
                </button>
  
              </div>
  
            </div>
  
          </div>
        ) : header ? (
  
          <div className="p-5 sm:p-6">
  
            {/* ========================================= */}
            {/* PURCHASE HEADER */}
            {/* ========================================= */}
  
            <div className="flex flex-wrap justify-between gap-4">
  
              <div className="flex items-start gap-3">
  
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#3654FF]">
  
                  <ReceiptText size={28} />
  
                </div>
  
                <div>
  
                  <h2 className="text-xl font-bold text-slate-900">
  
                    {isWholesale
                      ? "Wholesale Order Details"
                      : "Direct Sales Invoice Details"}
  
                  </h2>
  
                  <p className="mt-1 text-sm text-slate-500">
  
                    Reference:{" "}
  
                    <span className="font-semibold text-slate-700">
                      {purchaseValue(
                        header.referenceNumber
                      )}
                    </span>
  
                  </p>
  
                  <p className="mt-1 text-xs text-slate-500">
                    Purchase ID: {header.purchaseId}
                  </p>
  
                </div>
  
              </div>
  
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-5 py-3">
  
                <p className="text-xs font-medium text-emerald-700">
                  Original Recorded Amount
                </p>
  
                <p className="mt-1 text-xl font-bold text-emerald-800">
                  {formatPurchaseMoney(
                    header.totalAmount
                  )}
                </p>
  
              </div>
  
            </div>
  
            {/* ========================================= */}
            {/* PURCHASE AND CUSTOMER INFORMATION */}
            {/* ========================================= */}
  
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
  
              <InformationField
                label="Customer Shop"
                value={header.shopName}
                icon={Store}
              />
  
              <InformationField
                label="Purchase Date"
                value={formatPurchaseDateTime(
                  header.createdAt
                )}
                icon={CalendarDays}
              />
  
              <InformationField
                label="Phone Number"
                value={header.phone}
                icon={Phone}
              />
  
              <InformationField
                label="Shop Address"
                value={header.address}
                icon={MapPin}
              />
  
              <InformationField
                label="Payment Method"
                value={purchaseStatusLabel(
                  header.paymentMethod
                )}
                icon={Wallet}
              />
  
              <InformationField label="Payment Status">
  
                <StatusBadge
                  status={header.paymentStatus}
                />
  
              </InformationField>
  
              <InformationField label="Purchase Status">
  
                <StatusBadge
                  status={header.status}
                />
  
              </InformationField>
  
              <InformationField
                label="Purchase Source"
                value={purchaseSourceLabel(
                  header.sourceType
                )}
                icon={Store}
              />
  
              {header.customerId != null && (
                <InformationField
                  label="Registered Customer ID"
                  value={header.customerId}
                />
              )}
  
            </div>
  
            {/* ========================================= */}
            {/* WHOLESALE STOCK DEDUCTION INFORMATION */}
            {/* ========================================= */}
  
            <StockDeductionInformation
              header={header}
            />
  
            {/* ========================================= */}
            {/* PURCHASE ITEMS */}
            {/* ========================================= */}
  
            <div className="mt-7 overflow-hidden rounded-xl border border-slate-200">
  
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
  
                <div className="flex items-center gap-2">
  
                  <Package
                    size={20}
                    className="text-[#3654FF]"
                  />
  
                  <h3 className="font-semibold text-slate-900">
                    Purchased Products & Batch Details
                  </h3>
  
                </div>
  
                <span className="text-xs text-slate-500">
                  {items.length} product lines
                </span>
  
              </div>
  
              {items.length === 0 ? (
                <div className="flex min-h-40 flex-col items-center justify-center p-6 text-center">
  
                  <Package
                    size={36}
                    className="mb-3 text-slate-300"
                  />
  
                  <p className="text-sm font-medium text-slate-600">
                    No recorded purchase items available.
                  </p>
  
                </div>
              ) : (
                <div className="overflow-x-auto">
  
                  <table className="w-full min-w-[1100px]">
  
                    <thead className="border-b border-slate-200 bg-slate-50">
  
                      <tr>
  
                        <th className={headingClass}>
                          Product
                        </th>
  
                        <th className={headingClass}>
                          Size
                        </th>
  
                        <th className={headingClass}>
                          Flavour
                        </th>
  
                        <th className={headingClass}>
                          Quantity
                        </th>
  
                        <th className={headingClass}>
                          Unit Price
                        </th>
  
                        <th className={headingClass}>
                          Line Total
                        </th>
  
                        <th className={headingClass}>
                          Recorded Batch Allocations
                        </th>
  
                      </tr>
  
                    </thead>
  
                    <tbody className="divide-y divide-slate-100">
  
                      {items.map((item, index) => (
                        <tr
                          key={item.itemId ?? index}
                          className="hover:bg-slate-50/60"
                        >
  
                          {/* PRODUCT NAME */}
  
                          <td className={cellClass}>
  
                            <p className="max-w-44 break-words font-semibold text-slate-900">
                              {purchaseValue(
                                item.productName,
                                purchaseValue(
                                  item.productId
                                )
                              )}
                            </p>
  
                            {item.productId != null && (
                              <p className="mt-1 text-xs text-slate-500">
                                {item.productId}
                              </p>
                            )}
  
                          </td>
  
                          {/* SIZE */}
  
                          <td className={cellClass}>
  
                            {purchaseValue(
                              item.size
                            )}
  
                          </td>
  
                          {/* FLAVOUR */}
  
                          <td className={cellClass}>
  
                            <span className="whitespace-nowrap rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                              {purchaseValue(
                                item.flavour
                              )}
                            </span>
  
                          </td>
  
                          {/* ORIGINAL PURCHASE QUANTITY */}
  
                          <td className={cellClass}>
  
                            <span className="font-semibold text-slate-900">
                              {formatPurchaseQuantity(
                                item.quantity
                              )}
                            </span>
  
                          </td>
  
                          {/* ORIGINAL UNIT PRICE */}
  
                          <td className={cellClass}>
  
                            <span className="whitespace-nowrap">
                              {formatPurchaseMoney(
                                item.unitPrice
                              )}
                            </span>
  
                          </td>
  
                          {/* ORIGINAL LINE TOTAL */}
  
                          <td className={cellClass}>
  
                            <span className="whitespace-nowrap font-semibold text-slate-900">
                              {formatPurchaseMoney(
                                item.lineTotal
                              )}
                            </span>
  
                          </td>
  
                          {/* ORIGINAL BATCH ALLOCATIONS */}
  
                          <td className={cellClass}>
  
                            <ItemBatchAllocations
                              item={item}
                            />
  
                          </td>
  
                        </tr>
                      ))}
  
                    </tbody>
  
                  </table>
  
                </div>
              )}
  
              {/* ======================================= */}
              {/* ORIGINAL PURCHASE TOTAL */}
              {/* ======================================= */}
  
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 p-5">
  
                <p className="text-sm font-semibold text-slate-600">
                  Original Recorded Purchase Total
                </p>
  
                <p className="text-xl font-bold text-slate-900">
                  {formatPurchaseMoney(
                    header.totalAmount
                  )}
                </p>
  
              </div>
  
            </div>
  
            {/* ========================================= */}
            {/* BATCH TRACEABILITY NOTICE */}
            {/* ========================================= */}
  
            {incompleteTraceability && (
              <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
  
                <AlertCircle
                  size={22}
                  className="mt-0.5 shrink-0 text-amber-700"
                />
  
                <div>
  
                  <p className="font-semibold text-amber-900">
                    Historical batch traceability is incomplete
                  </p>
  
                  <p className="mt-1 text-sm leading-relaxed text-amber-800">
  
                    Some purchased products have missing,
                    partial or inconsistent historical batch
                    allocations. Only original saved batch
                    information is displayed. Current
                    vehicle or factory inventory is not
                    used to guess previous allocations.
  
                  </p>
  
                </div>
  
              </div>
            )}
  
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-slate-500">
            No purchase details available.
          </div>
        )}
  
      </section>
    );
  }