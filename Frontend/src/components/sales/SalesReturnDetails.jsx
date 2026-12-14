import {
  useEffect,
  useId,
  useMemo,
  useRef,
} from "react";

import {
  X,
  Package,
  Truck,
  ReceiptText,
  Store,
  CalendarDays,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  RefreshCw,
  Loader2,
  Layers,
  AlertTriangle,
  ClipboardList,
} from "lucide-react";

// ==========================================
// CONFIGURATION
// ==========================================

const BUSINESS_ZONE = "Asia/Colombo";

// ==========================================
// DISPLAY HELPERS
// ==========================================

function displayValue(value) {
  if (
    value == null ||
    String(value).trim() === ""
  ) {
    return "Not available";
  }

  return String(value);
}

// ==========================================
// VALIDATE OPTIONAL QUANTITY
//
// Missing historical quantities must
// remain unavailable.
//
// Do not convert NULL values into zero.
// ==========================================

function optionalQuantity(value) {
  if (
    value == null ||
    typeof value === "boolean" ||
    String(value).trim() === ""
  ) {
    return null;
  }

  const quantity = Number(value);

  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 0
  ) {
    return null;
  }

  return quantity;
}

// ==========================================
// DISPLAY QUANTITY
// ==========================================

function displayQuantity(value) {
  const quantity =
    optionalQuantity(value);

  if (quantity === null) {
    return "Not available";
  }

  return (
    quantity.toLocaleString("en-LK") +
    (quantity === 1 ? " unit" : " units")
  );
}

// ==========================================
// DISPLAY NUMERIC COUNT
// ==========================================

function displayCount(value) {
  const count =
    optionalQuantity(value);

  return count === null
    ? "Not available"
    : count.toLocaleString("en-LK");
}

// ==========================================
// NORMALIZE BOOLEAN VALUE
//
// Supports backend boolean values and
// common serialized representations.
//
// Unknown values remain NULL.
// ==========================================

function optionalBoolean(value) {
  if (
    value === true ||
    value === 1 ||
    String(value ?? "")
      .trim()
      .toLowerCase() === "true" ||
    String(value ?? "").trim() === "1"
  ) {
    return true;
  }

  if (
    value === false ||
    value === 0 ||
    String(value ?? "")
      .trim()
      .toLowerCase() === "false" ||
    String(value ?? "").trim() === "0"
  ) {
    return false;
  }

  return null;
}

// ==========================================
// FORMAT RETURN DATE
//
// Preserve PostgreSQL DATE values without
// unintended timezone conversion.
//
// Timestamp values are displayed using
// Sri Lanka business time.
// ==========================================

function formatDate(value) {
  if (!value) {
    return "Not available";
  }

  const text =
    String(value).trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date = new Date(
      `${text}T00:00:00Z`
    );

    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== text
    ) {
      return text;
    }

    return date.toLocaleDateString(
      "en-GB",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }
    );
  }

  const date = new Date(text);

  if (!Number.isFinite(date.getTime())) {
    return text;
  }

  return date.toLocaleDateString(
    "en-GB",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: BUSINESS_ZONE,
    }
  );
}

// ==========================================
// FORMAT DATE AND TIME
//
// Used for:
// - Return registration timestamp.
// - Actual replacement issue timestamp.
// ==========================================

function formatDateTime(value) {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString(
    "en-GB",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZone: BUSINESS_ZONE,
    }
  );
}

// ==========================================
// HUMANIZE DATABASE STATUS
// ==========================================

function humanize(value) {
  if (
    value == null ||
    String(value).trim() === ""
  ) {
    return "Not available";
  }

  return String(value)
    .replaceAll("_", " ");
}

// ==========================================
// RETURN STATUS STYLING
//
// Existing return status remains
// independent of replacement batch
// traceability.
// ==========================================

function statusStyle(status) {
  const normalized =
    String(status ?? "")
      .trim()
      .toUpperCase();

  if (normalized === "REPLACED") {
    return "bg-green-50 text-green-700";
  }

  if (
    [
      "PENDING",
      "RECORDED",
      "PENDING_REPLACEMENT",
    ].includes(normalized)
  ) {
    return "bg-amber-50 text-amber-700";
  }

  if (
    [
      "REJECTED",
      "CANCELLED",
      "VOIDED",
    ].includes(normalized)
  ) {
    return "bg-red-50 text-red-700";
  }

  return "bg-slate-100 text-slate-600";
}

// ==========================================
// NEW: NORMALIZE REPLACEMENT BATCH RECORDS
//
// Database source:
//
// public.sales_return_replacements
//
// Existing database columns:
//
// id
// return_id
// vehicle_stock_id
// product_id
// product_name
// flavour
// replacement_batch_number
// quantity
// issued_at
//
// The actual replacement batch number
// must come from this saved information.
//
// Never use the original returned batch
// number as a replacement batch number.
// ==========================================

function normalizeReplacementRecords(record) {
  const source =
    record?.replacements ??
    record?.replacementRecords ??
    record?.replacement_records;

  // Missing array means that the detailed
  // replacement response is unavailable.

  if (!Array.isArray(source)) {
    return {
      loaded: false,
      invalidRecords: false,
      rows: [],
    };
  }

  const rows = [];

  const seenIds = new Set();

  let invalidRecords = false;

  source.forEach((item, index) => {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item)
    ) {
      invalidRecords = true;
      return;
    }

    const id =
      item.id ??
      item.replacementId ??
      item.replacement_id ??
      null;

    const returnId =
      item.returnId ??
      item.return_id ??
      null;

    const expectedReturnId =
      record?.id ??
      record?.returnId ??
      record?.return_id ??
      null;

    // Do not display replacement records
    // that belong to a different return.

    if (
      returnId != null &&
      expectedReturnId != null &&
      String(returnId) !==
        String(expectedReturnId)
    ) {
      invalidRecords = true;
      return;
    }

    // Prevent duplicate replacement rows
    // from being counted more than once.

    if (id != null) {
      const key = String(id);

      if (seenIds.has(key)) {
        invalidRecords = true;
        return;
      }

      seenIds.add(key);
    } else {
      invalidRecords = true;
    }

    const quantity =
      optionalQuantity(
        item.quantity ??
        item.replacementQuantity ??
        item.replacement_quantity
      );

    if (
      quantity === null ||
      quantity <= 0
    ) {
      invalidRecords = true;
    }

    rows.push({
      ...item,

      key:
        id != null
          ? `replacement-${id}`
          : `replacement-row-${index}`,

      id,

      returnId,

      vehicleStockId:
        item.vehicleStockId ??
        item.vehicle_stock_id ??
        null,

      productId:
        item.productId ??
        item.product_id ??
        null,

      productName:
        item.productName ??
        item.product_name ??
        null,

      flavour:
        item.flavour ??
        null,

      replacementBatchNumber:
        item.replacementBatchNumber ??
        item.replacement_batch_number ??
        null,

      quantity,

      issuedAt:
        item.issuedAt ??
        item.issued_at ??
        null,
    });
  });

  return {
    loaded: true,
    invalidRecords,
    rows,
  };
}

// ==========================================
// NEW: VERIFY REPLACEMENT BATCH HISTORY
//
// Compare:
//
// sales_product_returns.replacement_quantity
//
// against:
//
// SUM(sales_return_replacements.quantity)
//
// Old returns may have a saved replacement
// quantity without individual batch records.
//
// Historical records must not be modified
// or incorrectly treated as incomplete
// physical replacements.
//
// This verification concerns saved batch
// traceability only.
// ==========================================

function analyzeReplacementHistory(record) {
  const normalized =
    normalizeReplacementRecords(record);

  const rows =
    normalized.rows;

  const recordCount =
    normalized.loaded
      ? rows.length
      : null;

  const expectedQuantity =
    optionalQuantity(
      record?.replacementQuantity ??
      record?.replacement_quantity
    );

  const hasReplacementRecords =
    rows.length > 0;

  const allQuantitiesAvailable =
    hasReplacementRecords &&
    rows.every(
      (row) =>
        row.quantity !== null &&
        row.quantity > 0
    );

  // Missing historical detail rows must
  // not be displayed as zero replacements.

  const recordedQuantity =
    allQuantitiesAvailable
      ? rows.reduce(
          (total, row) =>
            total + row.quantity,
          0
        )
      : null;

  const allBatchNumbersAvailable =
    hasReplacementRecords &&
    rows.every(
      (row) =>
        row.replacementBatchNumber != null &&
        String(
          row.replacementBatchNumber
        ).trim() !== ""
    );

  const quantityMatched =
    expectedQuantity !== null &&
    recordedQuantity !== null &&
    expectedQuantity ===
      recordedQuantity;

  // ========================================
  // PRESERVE BACKEND VERIFICATION FLAGS
  // ========================================

  const backendRecordsAvailable =
    optionalBoolean(
      record?.replacementRecordsAvailable ??
      record?.replacement_records_available
    );

  const backendBatchDetailsAvailable =
    optionalBoolean(
      record?.replacementBatchDetailsAvailable ??
      record?.replacement_batch_details_available
    );

  const backendRecordsComplete =
    optionalBoolean(
      record?.replacementRecordsComplete ??
      record?.replacement_records_complete
    );

  const backendRecordCount =
    optionalQuantity(
      record?.replacementRecordCount ??
      record?.replacement_record_count
    );

  const backendRecordedQuantity =
    optionalQuantity(
      record?.recordedReplacementQuantity ??
      record?.recorded_replacement_quantity
    );

  // ========================================
  // VERIFY SERVER AND DISPLAYED TOTALS
  // ========================================

  const countMismatch =
    normalized.loaded &&
    backendRecordCount !== null &&
    backendRecordCount !== recordCount;

  const recordedQuantityMismatch =
    recordedQuantity !== null &&
    backendRecordedQuantity !== null &&
    recordedQuantity !==
      backendRecordedQuantity;

  const availabilityMismatch =
    (
      backendRecordsAvailable === true &&
      !hasReplacementRecords
    ) ||
    (
      backendRecordsAvailable === false &&
      hasReplacementRecords
    );

  // ========================================
  // COMPLETE BATCH TRACEABILITY
  //
  // The frontend must not override an
  // incomplete result reported by Spring Boot.
  // ========================================

  const recordsComplete =
    normalized.loaded &&
    !normalized.invalidRecords &&
    hasReplacementRecords &&
    allQuantitiesAvailable &&
    allBatchNumbersAvailable &&
    quantityMatched &&
    !countMismatch &&
    !recordedQuantityMismatch &&
    !availabilityMismatch &&
    backendRecordsAvailable !== false &&
    backendBatchDetailsAvailable !== false &&
    backendRecordsComplete !== false;

  // ========================================
  // COLLECT ACTUAL REPLACEMENT BATCH NUMBERS
  //
  // Use only saved replacement records.
  // ========================================

  const batchNumbers = [
    ...new Set(
      rows
        .map((row) =>
          String(
            row.replacementBatchNumber ?? ""
          ).trim()
        )
        .filter(Boolean)
    ),
  ];

  const flavours = [
    ...new Set(
      rows
        .map((row) =>
          String(
            row.flavour ?? ""
          ).trim()
        )
        .filter(Boolean)
    ),
  ];

  // ========================================
  // CALCULATE QUANTITY DIFFERENCE
  //
  // This is an informational comparison.
  //
  // It does not change any saved quantity
  // or perform inventory reconciliation.
  // ========================================

  const quantityDifference =
    expectedQuantity !== null &&
    recordedQuantity !== null
      ? expectedQuantity -
        recordedQuantity
      : null;

  return {
    loaded:
      normalized.loaded,

    invalidRecords:
      normalized.invalidRecords,

    rows,

    recordCount,

    expectedQuantity,

    recordedQuantity,

    quantityDifference,

    hasReplacementRecords,

    allBatchNumbersAvailable,

    quantityMatched,

    recordsComplete,

    batchNumbers,

    flavours,

    countMismatch,

    recordedQuantityMismatch,

    availabilityMismatch,
  };
}

// ==========================================
// REUSABLE DETAIL ROW
// ==========================================

function DetailRow({
  label,
  value,
  highlight = false,
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 py-3 last:border-0">

      <span className="text-sm text-slate-500">
        {label}
      </span>

      <span
        className={
          "max-w-full break-words text-right text-sm font-semibold " +
          (
            highlight
              ? "text-[#3654FF]"
              : "text-[#17265B]"
          )
        }
      >
        {displayValue(value)}
      </span>

    </div>
  );
}

// ==========================================
// REUSABLE DETAILS SECTION
// ==========================================

function DetailsSection({
  title,
  icon: Icon,
  children,
}) {
  return (
    <section className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">

      <h3 className="mb-2 flex items-center gap-2 font-bold text-[#17265B]">

        <Icon
          size={19}
          className="shrink-0 text-[#3654FF]"
        />

        {title}

      </h3>

      {children}

    </section>
  );
}

// ==========================================
// NEW: REPLACEMENT VERIFICATION STATUS
//
// Separate from the existing REPLACED
// return status.
//
// Possible display states:
//
// MATCHED
//
// HISTORICAL DETAILS UNAVAILABLE
//
// INCOMPLETE REPLACEMENT RECORDS
//
// REPLACEMENT DETAILS UNAVAILABLE
// ==========================================

function ReplacementVerification({
  analysis,
}) {
  // ----------------------------------------
  // Detailed replacement response missing.
  // ----------------------------------------

  if (!analysis.loaded) {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
      >

        <AlertCircle
          size={22}
          className="shrink-0 text-slate-500"
        />

        <div>

          <h4 className="font-bold text-slate-700">
            Replacement Details Unavailable
          </h4>

          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Individual replacement production batch
            information was not included in the
            current server response.
          </p>

        </div>

      </div>
    );
  }

  // ----------------------------------------
  // Historical returns with no saved
  // replacement allocation records.
  // ----------------------------------------

  if (
    !analysis.hasReplacementRecords &&
    !analysis.invalidRecords &&
    !analysis.countMismatch &&
    !analysis.availabilityMismatch &&
    !analysis.recordedQuantityMismatch
  ) {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4"
      >

        <AlertTriangle
          size={22}
          className="shrink-0 text-amber-600"
        />

        <div>

          <h4 className="font-bold text-amber-800">
            Historical Batch Details Unavailable
          </h4>

          <p className="mt-1 text-sm leading-relaxed text-amber-700">
            No individual replacement production batch
            records are available for this return.
            The original saved replacement quantity
            is retained.
          </p>

          <p className="mt-2 text-xs leading-relaxed text-amber-700">
            Missing batch history does not mean that
            the replacement was not issued. The original
            return status remains unchanged.
          </p>

        </div>

      </div>
    );
  }

  // ----------------------------------------
  // Complete replacement batch history.
  // ----------------------------------------

  if (analysis.recordsComplete) {
    return (
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4"
      >

        <CheckCircle2
          size={22}
          className="shrink-0 text-green-600"
        />

        <div>

          <h4 className="font-bold text-green-800">
            Replacement Batch Records Matched
          </h4>

          <p className="mt-1 text-sm leading-relaxed text-green-700">
            The total quantity recorded in the replacement
            production batch records matches the saved
            replacement quantity.
          </p>

          <p className="mt-2 text-xs text-green-700">

            Recorded quantity:{" "}

            <strong>
              {displayQuantity(
                analysis.recordedQuantity
              )}
            </strong>

          </p>

        </div>

      </div>
    );
  }

  // ----------------------------------------
  // Existing replacement records are
  // incomplete or inconsistent.
  //
  // Do not perform automatic corrections.
  // ----------------------------------------

  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4"
    >

      <AlertTriangle
        size={22}
        className="shrink-0 text-amber-600"
      />

      <div className="min-w-0">

        <h4 className="font-bold text-amber-800">
          Incomplete Replacement Batch Records
        </h4>

        <p className="mt-1 text-sm leading-relaxed text-amber-700">
          The saved replacement batch information
          is incomplete or does not match the
          main return record.
        </p>

        <div className="mt-3 space-y-2 text-xs leading-relaxed text-amber-800">

          {!analysis.quantityMatched && (

            <p>
              The recorded replacement quantity
              does not match, or cannot be compared
              with, the saved replacement quantity.
            </p>

          )}

          {!analysis.allBatchNumbersAvailable && (

            <p>
              One or more replacement production
              batch numbers are unavailable.
            </p>

          )}

          {analysis.invalidRecords && (

            <p>
              Invalid or duplicate replacement
              records were detected.
            </p>

          )}

          {analysis.countMismatch && (

            <p>
              The replacement record count does not
              match the server summary.
            </p>

          )}

          {analysis.recordedQuantityMismatch && (

            <p>
              The replacement quantity returned
              by the server does not match the
              individual replacement records.
            </p>

          )}

          {analysis.availabilityMismatch && (

            <p>
              Replacement availability information
              does not match the returned records.
            </p>

          )}

        </div>

        <p className="mt-3 text-xs font-semibold text-amber-800">
          Review the saved records before relying on
          this batch information for inventory auditing.
          No inventory changes have been made.
        </p>

      </div>

    </div>
  );
}

// ==========================================
// NEW: REPLACEMENT PRODUCTION BATCH TABLE
//
// Displays actual replacement records
// saved in:
//
// public.sales_return_replacements
//
// Multiple batches can be displayed
// for a single product return.
// ==========================================

function ReplacementBatchTable({
  analysis,
}) {
  return (
    <DetailsSection
      title="Replacement Production Batch Records"
      icon={Layers}
    >

      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        Actual production batches used to issue
        replacement products from the selected lorry.
        These are saved historical records, not
        current lorry inventory.
      </p>

      {/* ================================== */}
      {/* REPLACEMENT RECORD SUMMARY */}
      {/* ================================== */}

      <div className="mt-4 grid gap-3 sm:grid-cols-3">

        <article className="rounded-xl border border-slate-200 bg-slate-50 p-3">

          <p className="text-xs font-semibold text-slate-500">
            Replacement Records
          </p>

          <p className="mt-2 break-words text-lg font-bold text-[#17265B]">

            {displayCount(
              analysis.recordCount
            )}

          </p>

        </article>

        <article className="rounded-xl border border-blue-100 bg-blue-50 p-3">

          <p className="text-xs font-semibold text-slate-500">
            Saved Replacement Quantity
          </p>

          <p className="mt-2 break-words text-lg font-bold text-[#3654FF]">

            {displayQuantity(
              analysis.expectedQuantity
            )}

          </p>

        </article>

        <article className="rounded-xl border border-slate-200 bg-slate-50 p-3">

          <p className="text-xs font-semibold text-slate-500">
            Batch-Recorded Quantity
          </p>

          <p
            className={
              "mt-2 break-words text-lg font-bold " +
              (
                analysis.recordsComplete
                  ? "text-green-700"
                  : "text-slate-700"
              )
            }
          >

            {displayQuantity(
              analysis.recordedQuantity
            )}

          </p>

        </article>

      </div>

      {/* ================================== */}
      {/* REPLACEMENT BATCH RECORDS */}
      {/* ================================== */}

      {analysis.hasReplacementRecords ? (

        <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">

          <table className="w-full min-w-[880px] text-left text-sm">

            <thead className="bg-slate-100 text-slate-600">

              <tr>

                <th
                  scope="col"
                  className="p-3"
                >
                  Record ID
                </th>

                <th
                  scope="col"
                  className="p-3"
                >
                  Product
                </th>

                <th
                  scope="col"
                  className="p-3"
                >
                  Flavour
                </th>

                <th
                  scope="col"
                  className="p-3"
                >
                  Replacement Batch
                </th>

                <th
                  scope="col"
                  className="p-3"
                >
                  Vehicle Stock ID
                </th>

                <th
                  scope="col"
                  className="p-3 text-right"
                >
                  Quantity
                </th>

                <th
                  scope="col"
                  className="p-3"
                >
                  Issued At
                </th>

              </tr>

            </thead>

            <tbody>

              {analysis.rows.map((item) => (

                <tr
                  key={item.key}
                  className="border-t border-slate-200 bg-white hover:bg-slate-50"
                >

                  {/* REPLACEMENT RECORD ID */}

                  <td className="p-3 font-semibold text-[#17265B]">

                    {item.id != null
                      ? `#${item.id}`
                      : "Not available"}

                  </td>

                  {/* REPLACEMENT PRODUCT */}

                  <td className="p-3">

                    <p className="font-semibold text-[#17265B]">

                      {displayValue(
                        item.productName ??
                        item.productId
                      )}

                    </p>

                    <p className="mt-1 text-xs text-slate-500">

                      {displayValue(
                        item.productId
                      )}

                    </p>

                  </td>

                  {/* ACTUAL REPLACEMENT FLAVOUR */}

                  <td className="p-3">

                    {displayValue(
                      item.flavour
                    )}

                  </td>

                  {/* ACTUAL REPLACEMENT BATCH */}

                  <td className="p-3">

                    {item.replacementBatchNumber != null &&
                      String(
                        item.replacementBatchNumber
                      ).trim() !== "" ? (

                        <span className="inline-flex whitespace-nowrap rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#3654FF]">

                          {String(
                            item.replacementBatchNumber
                          )}

                        </span>

                      ) : (

                        <span className="text-xs text-amber-700">

                          Not available

                        </span>

                      )}

                  </td>

                  {/* VEHICLE AGGREGATE STOCK ID */}

                  <td className="p-3 text-slate-600">

                    {displayValue(
                      item.vehicleStockId
                    )}

                  </td>

                  {/* QUANTITY ISSUED FROM BATCH */}

                  <td className="whitespace-nowrap p-3 text-right font-bold text-[#3654FF]">

                    {displayQuantity(
                      item.quantity
                    )}

                  </td>

                  {/* REPLACEMENT ISSUE TIMESTAMP */}

                  <td className="whitespace-nowrap p-3 text-xs text-slate-600">

                    {formatDateTime(
                      item.issuedAt
                    )}

                  </td>

                </tr>

              ))}

            </tbody>

            <tfoot className="border-t border-slate-200 bg-slate-50">

              <tr>

                <td
                  colSpan={5}
                  className="p-3 font-bold text-[#17265B]"
                >

                  Total Recorded Replacement Units

                </td>

                <td
                  className={
                    "whitespace-nowrap p-3 text-right font-bold " +
                    (
                      analysis.recordsComplete
                        ? "text-green-700"
                        : "text-[#17265B]"
                    )
                  }
                >

                  {displayQuantity(
                    analysis.recordedQuantity
                  )}

                </td>

                <td className="p-3" />

              </tr>

            </tfoot>

          </table>

        </div>

      ) : (

        <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">

          <Layers
            size={30}
            className="mx-auto text-slate-400"
          />

          <p className="mt-3 text-sm font-semibold text-slate-600">

            {analysis.loaded
              ? "No replacement batch records found."
              : "Replacement batch information unavailable."}

          </p>

          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            The original saved replacement information
            remains available in Replacement Product Details.
          </p>

        </div>

      )}

      {/* ================================== */}
      {/* REPLACEMENT QUANTITY COMPARISON */}
      {/* ================================== */}

      {analysis.hasReplacementRecords &&
        analysis.expectedQuantity !== null &&
        analysis.recordedQuantity !== null && (

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">

            <h4 className="mb-2 flex items-center gap-2 text-sm font-bold text-[#17265B]">

              <ClipboardList size={17} />

              Replacement Quantity Verification

            </h4>

            <DetailRow
              label="Expected Replacement Quantity"
              value={
                displayQuantity(
                  analysis.expectedQuantity
                )
              }
            />

            <DetailRow
              label="Recorded Batch Quantity"
              value={
                displayQuantity(
                  analysis.recordedQuantity
                )
              }
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3">

              <span className="text-sm text-slate-500">
                Quantity Difference
              </span>

              <strong
                className={
                  "text-sm " +
                  (
                    analysis.quantityDifference === 0
                      ? "text-green-700"
                      : "text-rose-600"
                  )
                }
              >

                {
                  analysis.quantityDifference === 0

                    ? "0 units"

                    : analysis.quantityDifference > 0

                      ? `${analysis.quantityDifference.toLocaleString("en-LK")} units missing from batch records`

                      : `${Math.abs(
                          analysis.quantityDifference
                        ).toLocaleString("en-LK")} excess units in batch records`
                }

              </strong>

            </div>

          </div>

        )}

      {/* ================================== */}
      {/* BATCH TRACEABILITY VERIFICATION */}
      {/* ================================== */}

      <div className="mt-4">

        <ReplacementVerification
          analysis={analysis}
        />

      </div>

    </DetailsSection>
  );
}

// ==========================================
// MAIN RETURN DETAILS COMPONENT
//
// Existing props:
//
// returnRecord
// onClose
//
// New optional props:
//
// onRefresh
// refreshing
//
// Compatible with updated
// SalesReturnsPanel.jsx.
//
// Read-only functionality.
//
// This component does not:
// - Create product returns.
// - Deduct replacement stock.
// - Modify production batch stock.
// - Change payment balances.
// - Change invoice totals.
// - Change saved return statuses.
// ==========================================

export default function SalesReturnDetails({
  returnRecord,
  onClose,
  onRefresh,
  refreshing = false,
}) {

  // ========================================
  // DIALOG REFERENCES
  // ========================================

  const dialogRef =
    useRef(null);

  const closeButtonRef =
    useRef(null);

  const closeCallbackRef =
    useRef(onClose);

  const titleId =
    useId();

  const validRecord =
    Boolean(
      returnRecord &&
      typeof returnRecord === "object" &&
      !Array.isArray(returnRecord)
    );

  const returnId =
    returnRecord?.returnId ??
    returnRecord?.id ??
    returnRecord?.return_id ??
    null;

  // ========================================
  // PRESERVE CURRENT CLOSE CALLBACK
  //
  // Avoid resetting keyboard focus and
  // background scrolling whenever the
  // selected return is refreshed.
  // ========================================

  useEffect(() => {
    closeCallbackRef.current = onClose;
  }, [onClose]);

  // ========================================
  // NEW: ANALYZE REPLACEMENT BATCH HISTORY
  //
  // Recalculate only when the saved
  // return response changes.
  //
  // No API mutation is performed.
  // ========================================

  const replacementAnalysis =
    useMemo(
      () =>
        analyzeReplacementHistory(
          returnRecord
        ),
      [returnRecord]
    );

  // ========================================
  // HANDLE ESCAPE KEY, FOCUS AND SCROLLING
  //
  // Keep the dialog open during successful
  // refreshes of the same return.
  //
  // Focus is restored when the dialog
  // is closed or unmounted.
  // ========================================

  useEffect(() => {
    if (!validRecord) {
      return;
    }

    const previousOverflow =
      document.body.style.overflow;

    const previousFocus =
      document.activeElement;

    document.body.style.overflow =
      "hidden";

    // Focus the close button when opening.

    if (closeButtonRef.current) {
      closeButtonRef.current.focus();
    } else {
      dialogRef.current?.focus();
    }

    function handleKeyDown(event) {

      // ----------------------------------
      // CLOSE ON ESCAPE KEY
      // ----------------------------------

      if (event.key === "Escape") {

        event.preventDefault();

        closeCallbackRef.current?.();

        return;
      }

      // ----------------------------------
      // KEEP KEYBOARD FOCUS INSIDE DIALOG
      // ----------------------------------

      if (
        event.key !== "Tab" ||
        !dialogRef.current
      ) {
        return;
      }

      const dialog =
        dialogRef.current;

      const elements = Array.from(
        dialog.querySelectorAll(
          'button:not([disabled]), ' +
          'a[href], ' +
          'input:not([disabled]), ' +
          'select:not([disabled]), ' +
          'textarea:not([disabled]), ' +
          '[tabindex]:not([tabindex="-1"])'
        )
      ).filter(
        (element) =>
          element.tabIndex >= 0 &&
          element.getClientRects().length > 0 &&
          !element.closest('[aria-hidden="true"]')
      );

      if (elements.length === 0) {

        event.preventDefault();

        dialog.focus();

        return;
      }

      const first =
        elements[0];

      const last =
        elements[elements.length - 1];

      const current =
        document.activeElement;

      if (
        !dialog.contains(current) ||
        current === dialog
      ) {

        event.preventDefault();

        if (event.shiftKey) {
          last.focus();
        } else {
          first.focus();
        }

        return;
      }

      if (
        event.shiftKey &&
        current === first
      ) {

        event.preventDefault();

        last.focus();

      } else if (
        !event.shiftKey &&
        current === last
      ) {

        event.preventDefault();

        first.focus();
      }
    }

    document.addEventListener(
      "keydown",
      handleKeyDown
    );

    return () => {

      document.body.style.overflow =
        previousOverflow;

      document.removeEventListener(
        "keydown",
        handleKeyDown
      );

      if (
        previousFocus &&
        previousFocus.isConnected &&
        typeof previousFocus.focus === "function"
      ) {
        previousFocus.focus();
      }
    };

  }, [
    validRecord,
    returnId,
  ]);

  // ========================================
  // VALIDATE RETURN RECORD
  // ========================================

  if (!validRecord) {
    return null;
  }

  const record =
    returnRecord;

  // ========================================
  // ORIGINAL INVOICE INFORMATION
  //
  // Original invoice remains optional
  // under the existing return workflow.
  // ========================================

  const originalBillId =
    record.originalBillId ??
    record.original_bill_id ??
    record.billId ??
    null;

  const invoiceNumber =
    record.originalInvoiceNumber ??
    record.invoiceNumber ??
    (
      originalBillId != null &&
      String(originalBillId).trim() !== ""

        ? `INV-${originalBillId}`

        : null
    );

  // ========================================
  // EXISTING RETURN STATUS
  //
  // Preserve actual database status.
  //
  // Batch verification is independent
  // of the existing return status.
  // ========================================

  const status =
    String(record.status ?? "")
      .trim()
      .toUpperCase();

  const replacementCompleted =
    status === "REPLACED";

  // ========================================
  // VEHICLE INFORMATION
  // ========================================

  const vehicleId =
    record.vehicleId ??
    record.vehicle_id ??
    null;

  const vehicle =
    record.vehicleNumber ??
    record.vehicle_number ??
    (
      vehicleId != null
        ? `Vehicle #${vehicleId}`
        : null
    );

  // ========================================
  // SAVED REPLACEMENT PRODUCT INFORMATION
  //
  // Use the original return record first.
  //
  // Replacement flavour may also be
  // obtained from actual saved replacement
  // records.
  //
  // Never derive replacement details
  // from current lorry inventory.
  // ========================================

  const replacementFlavour =
    replacementAnalysis.flavours.length > 0

      ? replacementAnalysis.flavours.join(", ")

      : (
          record.replacementFlavour ??
          record.replacement_flavour ??
          null
        );

  // ========================================
  // REPLACEMENT BATCH DISPLAY
  //
  // Actual saved production batch records
  // take priority over older summary fields.
  //
  // Multiple batches are supported.
  //
  // No fallback to record.batchNumber.
  // ========================================

  let replacementBatchDisplay = null;

  if (
    replacementAnalysis.batchNumbers.length > 0
  ) {

    replacementBatchDisplay =
      replacementAnalysis.batchNumbers.join(", ");

    if (
      !replacementAnalysis.allBatchNumbersAvailable
    ) {
      replacementBatchDisplay +=
        " (additional batch details unavailable)";
    }

  } else {

    replacementBatchDisplay =
      record.replacementBatchNumber ??
      record.replacement_batch_number ??
      null;
  }

  // ========================================
  // REFRESH SUPPORT
  //
  // Uses the callback provided by the
  // updated SalesReturnsPanel.jsx.
  //
  // The parent performs:
  //
  // GET /api/sales/returns/{returnId}
  //
  // Existing popup remains read-only.
  // ========================================

  const canRefresh =
    typeof onRefresh === "function";

  async function handleRefresh() {
    if (
      !canRefresh ||
      refreshing
    ) {
      return;
    }

    // Parent component handles API errors
    // and loading states.

    try {

      await onRefresh();

    } catch (err) {

      console.warn(
        "Unable to refresh return details:",
        err
      );
    }
  }

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-3 sm:p-6"

      onClick={(event) => {
        if (
          event.target ===
          event.currentTarget
        ) {
          onClose?.();
        }
      }}
    >

      <section
        ref={dialogRef}

        role="dialog"

        aria-modal="true"

        aria-labelledby={titleId}

        aria-busy={Boolean(refreshing)}

        tabIndex={-1}

        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl outline-none"
      >

        {/* ================================== */}
        {/* HEADER */}
        {/* ================================== */}

        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 p-5 sm:p-6">

          <div className="flex min-w-0 items-start gap-3">

            <div className="shrink-0 rounded-xl bg-blue-50 p-3 text-[#3654FF]">

              <RotateCcw size={24} />

            </div>

            <div className="min-w-0">

              <h2
                id={titleId}
                className="break-words text-xl font-bold text-[#17265B]"
              >

                Product Return #{displayValue(returnId)}

              </h2>

              <p className="mt-1 text-sm text-slate-500">

                Saved return and replacement details

              </p>

              {/* EXISTING RETURN STATUS */}

              <span
                className={
                  "mt-3 inline-flex rounded-full px-3 py-1 text-xs font-bold " +
                  statusStyle(status)
                }
              >

                {humanize(status)}

              </span>

            </div>

          </div>

          <div className="flex shrink-0 items-center gap-2">

            {/* NEW: REFRESH RETURN DETAILS */}

            {canRefresh && (

              <button
                type="button"

                aria-label="Refresh return details"

                title="Refresh return details"

                onClick={handleRefresh}

                disabled={refreshing}

                className="inline-flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 p-2.5 text-sm font-semibold text-[#3654FF] hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
              >

                <RefreshCw
                  size={18}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />

                <span className="hidden sm:inline">

                  {refreshing
                    ? "Refreshing..."
                    : "Refresh"}

                </span>

              </button>

            )}

            {/* EXISTING CLOSE BUTTON */}

            <button
              ref={closeButtonRef}

              type="button"

              aria-label="Close return details"

              onClick={onClose}

              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
            >

              <X size={22} />

            </button>

          </div>

        </header>

        {/* ================================== */}
        {/* NEW: BACKGROUND REFRESH MESSAGE */}
        {/* ================================== */}

        {refreshing && (

          <div
            role="status"
            aria-live="polite"
            className="flex shrink-0 items-center gap-2 border-b border-blue-100 bg-blue-50 px-5 py-3 text-xs font-semibold text-blue-700"
          >

            <Loader2
              size={16}
              className="shrink-0 animate-spin"
            />

            Retrieving the latest saved return
            and replacement batch records...

          </div>

        )}

        {/* ================================== */}
        {/* SCROLLABLE DETAILS */}
        {/* ================================== */}

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain bg-slate-50 p-5 sm:p-6">

          {/* ================================== */}
          {/* UPDATED: RETURN SUMMARY */}
          {/* ================================== */}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">

            {/* RETURNED QUANTITY */}

            <article className="rounded-xl border border-blue-100 bg-blue-50 p-4">

              <p className="text-xs font-semibold text-slate-500">

                Returned Quantity

              </p>

              <p className="mt-2 break-words text-2xl font-bold text-[#3654FF]">

                {displayQuantity(
                  record.returnedQuantity ??
                  record.returned_quantity
                )}

              </p>

            </article>

            {/* EXISTING REPLACEMENT QUANTITY */}

            <article className="rounded-xl border border-green-100 bg-green-50 p-4">

              <p className="text-xs font-semibold text-slate-500">

                {replacementCompleted
                  ? "Replaced Quantity"
                  : "Saved Replacement Quantity"}

              </p>

              <p className="mt-2 break-words text-2xl font-bold text-green-700">

                {displayQuantity(
                  record.replacementQuantity ??
                  record.replacement_quantity
                )}

              </p>

            </article>

            {/* NEW: RECORDED BATCH QUANTITY */}

            <article className="rounded-xl border border-slate-200 bg-white p-4">

              <p className="text-xs font-semibold text-slate-500">

                Batch-Recorded Replacement Quantity

              </p>

              <p
                className={
                  "mt-2 break-words text-2xl font-bold " +
                  (
                    replacementAnalysis.recordsComplete
                      ? "text-green-700"
                      : "text-slate-600"
                  )
                }
              >

                {displayQuantity(
                  replacementAnalysis.recordedQuantity
                )}

              </p>

              <p className="mt-2 text-xs text-slate-500">

                {
                  replacementAnalysis.hasReplacementRecords

                    ? `${replacementAnalysis.recordCount} saved replacement records`

                    : "Individual batch history unavailable."
                }

              </p>

            </article>

          </div>

          {/* ================================== */}
          {/* CUSTOMER INFORMATION */}
          {/* ================================== */}

          <DetailsSection
            title="Customer Information"
            icon={Store}
          >

            <DetailRow
              label="Shop Name"

              value={
                record.shopName ??
                record.shop_name ??
                record.customerName
              }
            />

            <DetailRow
              label="Phone Number"

              value={
                record.shopPhone ??
                record.shop_phone ??
                record.customerPhone
              }
            />

          </DetailsSection>

          {/* ================================== */}
          {/* RETURN AND ORIGINAL INVOICE */}
          {/* ================================== */}

          <DetailsSection
            title="Return Information"
            icon={ReceiptText}
          >

            <DetailRow
              label="Return ID"

              value={
                returnId != null
                  ? `#${returnId}`
                  : null
              }
            />

            <DetailRow
              label="Original Invoice"

              value={
                invoiceNumber ??
                "No original invoice linked"
              }

              highlight
            />

            <DetailRow
              label="Vehicle"

              value={vehicle}
            />

            <DetailRow
              label="Return Date"

              value={
                formatDate(
                  record.returnDate ??
                  record.return_date
                )
              }
            />

            <DetailRow
              label="Recorded At"

              value={
                formatDateTime(
                  record.createdAt ??
                  record.created_at
                )
              }
            />

            <DetailRow
              label="Return Status"

              value={
                humanize(status)
              }
            />

          </DetailsSection>

          {/* ================================== */}
          {/* RETURNED PRODUCT DETAILS */}
          {/* ================================== */}

          <DetailsSection
            title="Returned Product Details"
            icon={Package}
          >

            <DetailRow
              label="Product ID"

              value={
                record.productId ??
                record.product_id
              }
            />

            <DetailRow
              label="Product Name"

              value={
                record.productName ??
                record.product_name
              }

              highlight
            />

            <DetailRow
              label="Flavour"

              value={record.flavour}
            />

            <DetailRow
              label="Product Size"

              value={record.size}
            />

            <DetailRow
              label="Original Returned Production Batch"

              value={
                record.batchNumber ??
                record.batch_number
              }

              highlight
            />

            <DetailRow
              label="Returned Quantity"

              value={
                displayQuantity(
                  record.returnedQuantity ??
                  record.returned_quantity
                )
              }
            />

            <DetailRow
              label="Stock Condition"

              value={
                humanize(
                  record.stockCondition ??
                  record.stock_condition
                )
              }
            />

            {/* ================================== */}
            {/* EXISTING RETURN REASON */}
            {/* ================================== */}

            <div className="mt-4 rounded-xl bg-amber-50 p-4">

              <div className="flex items-center gap-2 text-sm font-bold text-amber-800">

                <AlertCircle size={17} />

                Return Reason

              </div>

              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-amber-900">

                {displayValue(
                  record.returnReason ??
                  record.return_reason ??
                  record.reason
                )}

              </p>

            </div>

            {/* ================================== */}
            {/* QUARANTINED STOCK INFORMATION */}
            {/* ================================== */}

            {String(
              record.stockCondition ??
              record.stock_condition ??
              ""
            )
              .trim()
              .toUpperCase() === "QUARANTINED" && (

                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">

                  <AlertTriangle
                    size={17}
                    className="shrink-0"
                  />

                  <p>
                    The returned product is recorded
                    as quarantined stock and must not
                    be included in saleable lorry inventory.
                  </p>

                </div>

              )}

          </DetailsSection>

          {/* ================================== */}
          {/* UPDATED: REPLACEMENT PRODUCT */}
          {/* ================================== */}

          <DetailsSection
            title="Replacement Product Details"
            icon={Truck}
          >

            <DetailRow
              label="Replacement Product ID"

              value={
                record.replacementProductId ??
                record.replacement_product_id
              }
            />

            <DetailRow
              label="Replacement Product"

              value={
                record.replacementProductName ??
                record.replacement_product_name
              }

              highlight
            />

            <DetailRow
              label="Replacement Flavour"

              value={
                replacementFlavour
              }
            />

            <DetailRow
              label={
                replacementAnalysis.batchNumbers.length > 1

                  ? "Replacement Production Batches"

                  : "Replacement Production Batch"
              }

              value={
                replacementBatchDisplay
              }

              highlight
            />

            <DetailRow
              label="Replacement Stock ID"

              value={
                record.replacementStockId ??
                record.replacement_stock_id
              }
            />

            <DetailRow
              label="Saved Replacement Quantity"

              value={
                displayQuantity(
                  record.replacementQuantity ??
                  record.replacement_quantity
                )
              }
            />

            <DetailRow
              label="Recorded Replacement Batch Count"

              value={
                displayCount(
                  replacementAnalysis.recordCount
                )
              }
            />

            <p className="mt-3 text-xs leading-relaxed text-slate-500">

              Replacement product information is obtained
              from the saved return record and recorded
              replacement allocations. Replacement batches
              may differ from the original returned batch.

            </p>

          </DetailsSection>

          {/* ================================== */}
          {/* NEW: ACTUAL REPLACEMENT BATCH TABLE */}
          {/*
            Data source:

            returnRecord.replacements

            Each saved replacement allocation
            displays:

            - Replacement record ID.
            - Product ID and name.
            - Flavour.
            - Actual replacement batch number.
            - Vehicle stock ID.
            - Quantity issued.
            - Issue timestamp.

            Historical records without replacement
            allocations remain available.
          */}
          {/* ================================== */}

          <ReplacementBatchTable
            analysis={
              replacementAnalysis
            }
          />


          {replacementCompleted && (

            <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4">

              <CheckCircle2
                size={22}
                className="shrink-0 text-green-600"
              />

              <div>

                <h4 className="font-bold text-green-800">

                  Replacement Completed

                </h4>

                <p className="mt-1 text-sm leading-relaxed text-green-700">

                  This return has been recorded
                  with REPLACED status in the
                  existing return history.

                </p>

                {replacementAnalysis.recordsComplete && (

                  <p className="mt-2 text-xs leading-relaxed text-green-700">

                    The recorded replacement production
                    batch quantities also match the
                    saved replacement quantity.

                  </p>

                )}

                {!replacementAnalysis.recordsComplete && (

                  <p className="mt-2 text-xs leading-relaxed text-green-700">

                    The return status is preserved.
                    Replacement batch traceability
                    is reported separately above.

                  </p>

                )}

              </div>

            </div>

          )}

          {/* ================================== */}
          {/* EXISTING DATE INFORMATION */}
          {/* ================================== */}

          <div className="flex items-start gap-2 text-xs leading-relaxed text-slate-500">

            <CalendarDays
              size={16}
              className="shrink-0"
            />

            <p>

              Dates and times are displayed using Sri Lanka
              business time (Asia/Colombo). Missing historical
              information is displayed as Not available.

            </p>

          </div>

          {/* ================================== */}
          {/* READ-ONLY INFORMATION */}
          {/* ================================== */}

          <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-500">

            Viewing or refreshing this return record
            does not issue another replacement, deduct
            lorry stock, create an invoice, modify
            payment balances or change the saved
            return status.

          </div>

        </div>

        {/* ================================== */}
        {/* FOOTER */}
        {/* ================================== */}

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white p-5">

          <p className="text-xs text-slate-500">

            Read-only historical return record.

          </p>

          <div className="flex flex-wrap items-center gap-3">

            {/* NEW: OPTIONAL REFRESH BUTTON */}

            {canRefresh && (

              <button
                type="button"

                onClick={handleRefresh}

                disabled={refreshing}

                className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-white px-4 py-3 text-sm font-bold text-[#3654FF] hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
              >

                <RefreshCw
                  size={17}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />

                {refreshing
                  ? "Refreshing..."
                  : "Refresh Details"}

              </button>

            )}

            {/* EXISTING CLOSE BUTTON */}

            <button
              type="button"

              onClick={onClose}

              className="rounded-xl bg-[#3654FF] px-5 py-3 text-sm font-bold text-white hover:bg-[#2943D9]"
            >

              Close Details

            </button>

          </div>

        </footer>

      </section>

    </div>
  );
}