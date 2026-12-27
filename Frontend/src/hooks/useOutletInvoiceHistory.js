import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getOutletInvoiceHistory,
  getOutletInvoiceDetails,
} from "../services/outletInvoiceApi";

// =====================================================
// DEFAULT SETTINGS
// =====================================================

const DEFAULT_PAGE_SIZE = 20;

const DEFAULT_FILTERS = {
  fromDate: "",
  toDate: "",
  saleId: "",
};

// =====================================================
// RESPONSE NORMALIZATION
// =====================================================

function nonNegativeInteger(
  value,
  fallback = 0
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

  const number = Number(value);

  return Number.isInteger(number) &&
    number >= 0

    ? number

    : fallback;
}

// =====================================================
// NORMALIZE INVOICE HISTORY RESPONSE
//
// Existing history response normalization preserved.
//
// Supports existing response structures:
//
// data
// content
// invoices
// items
// records
// rows
//
// Existing pagination functionality remains unchanged.
// =====================================================

function normalizeHistoryResponse(
  response,
  requestedPage,
  requestedSize
) {
  const data =
    response?.data ?? response;

  const records = Array.isArray(data)

    ? data

    : data?.content ??
      data?.invoices ??
      data?.items ??
      data?.records ??
      data?.rows;

  if (!Array.isArray(records)) {
    throw new Error(
      "Invalid invoice history response received."
    );
  }

  const metadata =
    data?.pagination ?? data;

  const totalElements =
    nonNegativeInteger(
      metadata?.totalElements ??
        metadata?.totalRecords ??
        metadata?.totalCount ??
        metadata?.total,

      null
    );

  const page =
    nonNegativeInteger(
      metadata?.number ??
        metadata?.page,

      requestedPage
    );

  const size =
    nonNegativeInteger(
      metadata?.size ??
        metadata?.pageSize,

      requestedSize
    ) || requestedSize;

  const totalPages =
    nonNegativeInteger(
      metadata?.totalPages,

      totalElements === null

        ? null

        : Math.ceil(
            totalElements / size
          )
    );

  const hasNext =

    typeof metadata?.hasNext === "boolean"

      ? metadata.hasNext

      : typeof metadata?.last === "boolean"

        ? !metadata.last

        : totalPages !== null

          ? page + 1 < totalPages

          : records.length === size;

  return {
    invoices: records,

    page,

    size,

    totalElements,

    totalPages,

    hasNext,

    hasPrevious: page > 0,
  };
}

// =====================================================
// NEW: CHECK OBJECT RESPONSE
// =====================================================

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

// =====================================================
// NEW: NORMALIZE COMPLETE INVOICE DETAILS
//
// IMPORTANT:
//
// The updated Spring Boot backend returns:
//
// {
//   invoice: {...},
//   packagedItems: [...],
//   servingItems: [...],
//   packagedSubtotal: ...,
//   servingSubtotal: ...,
//   calculatedTotal: ...,
//   recordedTotal: ...,
//   reconciliationDifference: ...,
//   packagedQuantity: ...,
//   servingQuantity: ...,
//   totalQuantity: ...,
//   lineTotalsMatch: ...,
//   totalsMatch: ...,
//   quantitiesMatch: ...,
//   reconciliationRequired: ...,
//   reconciliationMessage: ...,
//   timeZone: ...,
//   generatedAt: ...
// }
//
// Each PackagedItem now also contains:
//
// batchNumber
// batchAllocations
//
// The complete response must be preserved.
//
// Do not select response.invoice by itself.
// That property contains only the invoice header.
//
// Batch normalization is already handled by:
//
// outletInvoiceApi.js
//
// Therefore, this hook does not independently
// reconstruct or recalculate batch information.
// =====================================================

function normalizeInvoiceDetailsResponse(
  response,
  requestedSaleId
) {
  // ===================================================
  // SUPPORT COMPLETE RESPONSE AND DATA WRAPPER
  //
  // Preserve the original invoice response.
  // ===================================================

  const data =
    response?.data ?? response;

  if (!isObject(data)) {
    throw new Error(
      "Invalid invoice details received."
    );
  }

  // ===================================================
  // VALIDATE INVOICE HEADER
  // ===================================================

  if (!isObject(data.invoice)) {
    throw new Error(
      "The original invoice header is unavailable."
    );
  }

  // ===================================================
  // VALIDATE REQUESTED SALE ID
  //
  // Ensure the returned invoice belongs to the
  // currently requested sale.
  //
  // Backend ownership validation remains
  // authoritative.
  // ===================================================

  const returnedSaleId =
    String(
      data.invoice.saleId ?? ""
    ).trim();

  const expectedSaleId =
    String(
      requestedSaleId ?? ""
    ).trim();

  if (
    !returnedSaleId ||
    returnedSaleId !== expectedSaleId
  ) {
    throw new Error(
      "The returned invoice does not match " +
      "the selected sale."
    );
  }

  // ===================================================
  // VALIDATE PACKAGED ITEMS
  //
  // An empty list is valid for serving-only invoices.
  // ===================================================

  if (!Array.isArray(data.packagedItems)) {
    throw new Error(
      "Packaged invoice items are unavailable."
    );
  }

  // ===================================================
  // VALIDATE SERVING ITEMS
  //
  // An empty list is valid for packaged-only invoices.
  // ===================================================

  if (!Array.isArray(data.servingItems)) {
    throw new Error(
      "Serving invoice items are unavailable."
    );
  }

  // ===================================================
  // VALIDATE PACKAGED ITEM RECORDS
  //
  // Missing historical batch information is allowed.
  //
  // Do not reject old invoices simply because
  // a production batch was not recorded.
  // ===================================================

  for (const item of data.packagedItems) {
    if (!isObject(item)) {
      throw new Error(
        "An invalid packaged invoice item was received."
      );
    }

    if (
      item.saleId != null &&
      String(item.saleId).trim() !== expectedSaleId
    ) {
      throw new Error(
        "A packaged product belongs to another invoice."
      );
    }

    // The updated API service normalizes missing
    // batch allocation information to an empty array.
    //
    // A missing list is also accepted for older
    // compatible backend responses.

    if (
      item.batchAllocations != null &&
      !Array.isArray(item.batchAllocations)
    ) {
      throw new Error(
        "Invalid historical batch allocation information."
      );
    }
  }

  // ===================================================
  // PRESERVE COMPLETE INVOICE DETAILS
  //
  // All original response fields are returned.
  //
  // Including:
  //
  // data.invoice
  // data.packagedItems
  // data.servingItems
  // data.recordedTotal
  // data.reconciliationRequired
  //
  // Each packaged item retains:
  //
  // item.batchNumber
  // item.batchAllocations
  //
  // No original quantity or price is changed.
  //
  // No batch number is converted into a number.
  //
  // Leading zeros such as "055" remain preserved.
  // ===================================================

  return data;
}

// =====================================================
// ERROR MESSAGE HELPER
// =====================================================

function getMessage(
  error,
  fallback
) {
  return error?.message || fallback;
}

// =====================================================
// CUSTOM HOOK
//
// Existing function name and enabled argument
// remain unchanged.
// =====================================================

export default function useOutletInvoiceHistory(
  enabled = true
) {
  // ===================================================
  // FILTER STATES
  // ===================================================

  const [filters, setFilters] =
    useState({
      ...DEFAULT_FILTERS,
    });

  const [appliedFilters, setAppliedFilters] =
    useState({
      ...DEFAULT_FILTERS,
    });

  // ===================================================
  // PAGINATION STATES
  // ===================================================

  const [page, setPage] =
    useState(0);

  const [pageSize, setPageSize] =
    useState(DEFAULT_PAGE_SIZE);

  // ===================================================
  // INVOICE HISTORY STATES
  // ===================================================

  const [invoices, setInvoices] =
    useState([]);

  const [totalElements, setTotalElements] =
    useState(null);

  const [totalPages, setTotalPages] =
    useState(null);

  const [hasNext, setHasNext] =
    useState(false);

  const [hasPrevious, setHasPrevious] =
    useState(false);

  // ===================================================
  // HISTORY LOADING STATES
  // ===================================================

  const [loading, setLoading] =
    useState(enabled);

  const [refreshing, setRefreshing] =
    useState(false);

  const [error, setError] =
    useState("");

  const [filterError, setFilterError] =
    useState("");

  // ===================================================
  // SELECTED INVOICE STATES
  //
  // invoiceDetails stores the complete saved invoice.
  //
  // Including original packaged products and
  // their historical batch allocations.
  // ===================================================

  const [selectedSaleId, setSelectedSaleId] =
    useState(null);

  const [invoiceDetails, setInvoiceDetails] =
    useState(null);

  const [detailsLoading, setDetailsLoading] =
    useState(false);

  const [detailsError, setDetailsError] =
    useState("");

  // ===================================================
  // REQUEST CONTROLLERS
  //
  // Prevent outdated invoice requests from
  // overwriting the current selected invoice.
  // ===================================================

  const historyController =
    useRef(null);

  const detailsController =
    useRef(null);

  // ===================================================
  // LOAD INVOICE HISTORY
  //
  // Existing history loading behaviour preserved.
  // ===================================================

  const loadHistory = useCallback(
    async ({ silent = false } = {}) => {
      if (!enabled) {
        return;
      }

      historyController.current?.abort();

      const controller =
        new AbortController();

      historyController.current =
        controller;

      setLoading(!silent);

      setRefreshing(silent);

      setError("");

      try {
        const response =
          await getOutletInvoiceHistory(
            {
              ...appliedFilters,

              page,

              size: pageSize,
            },

            {
              signal: controller.signal,
            }
          );

        if (controller.signal.aborted) {
          return;
        }

        const result =
          normalizeHistoryResponse(
            response,

            page,

            pageSize
          );

        // =============================================
        // CORRECT PAGE AFTER RECORD COUNT CHANGES
        // =============================================

        if (
          result.totalPages !== null &&
          result.totalPages > 0 &&
          page >= result.totalPages
        ) {
          setPage(
            result.totalPages - 1
          );

          return;
        }

        // =============================================
        // STORE INVOICE HISTORY
        // =============================================

        setInvoices(
          result.invoices
        );

        setTotalElements(
          result.totalElements
        );

        setTotalPages(
          result.totalPages
        );

        setHasNext(
          result.hasNext
        );

        setHasPrevious(
          result.hasPrevious
        );

      } catch (err) {
        if (
          controller.signal.aborted ||
          err?.name === "AbortError"
        ) {
          return;
        }

        setError(
          getMessage(
            err,

            "Unable to load invoice history."
          )
        );

        // =============================================
        // PRESERVE EXISTING ERROR BEHAVIOUR
        // =============================================

        if (
          !silent ||
          err?.status === 401 ||
          err?.status === 403
        ) {
          setInvoices([]);

          setTotalElements(null);

          setTotalPages(null);

          setHasNext(false);

          setHasPrevious(false);
        }

      } finally {
        if (
          !controller.signal.aborted &&
          historyController.current === controller
        ) {
          setLoading(false);

          setRefreshing(false);
        }
      }
    },

    [
      enabled,
      appliedFilters,
      page,
      pageSize,
    ]
  );

  // ===================================================
  // INITIAL LOAD AND FILTER CHANGES
  // ===================================================

  useEffect(() => {
    if (!enabled) {
      setInvoices([]);

      setLoading(false);

      setRefreshing(false);

      setTotalElements(null);

      setTotalPages(null);

      setHasNext(false);

      setHasPrevious(false);

      setError("");

      return;
    }

    loadHistory();

    return () => {
      historyController.current?.abort();
    };

  }, [
    enabled,
    loadHistory,
  ]);

  // ===================================================
  // UPDATE FILTER
  // ===================================================

  const updateFilter = useCallback(
    (name, value) => {
      if (
        !Object.prototype.hasOwnProperty.call(
          DEFAULT_FILTERS,

          name
        )
      ) {
        return;
      }

      setFilters((previous) => ({
        ...previous,

        [name]: value,
      }));

      setFilterError("");
    },

    []
  );

  // ===================================================
  // APPLY FILTERS
  //
  // Existing date filtering and numeric
  // sale ID search retained.
  // ===================================================

  const applyFilters = useCallback(() => {
    const nextFilters = {
      fromDate:
        String(
          filters.fromDate || ""
        ).trim(),

      toDate:
        String(
          filters.toDate || ""
        ).trim(),

      saleId:
        String(
          filters.saleId || ""
        ).trim(),
    };

    // ===============================================
    // VALIDATE DATE RANGE
    // ===============================================

    if (
      nextFilters.fromDate &&
      nextFilters.toDate &&
      nextFilters.fromDate > nextFilters.toDate
    ) {
      setFilterError(
        "From date cannot be after the to date."
      );

      return false;
    }

    // ===============================================
    // VALIDATE SALE ID
    // ===============================================

    if (
      nextFilters.saleId &&
      !/^[1-9]\d*$/.test(
        nextFilters.saleId
      )
    ) {
      setFilterError(
        "Please enter a valid numeric sale ID."
      );

      return false;
    }

    setFilterError("");

    setPage(0);

    setAppliedFilters(
      nextFilters
    );

    return true;

  }, [filters]);

  // ===================================================
  // CLEAR FILTERS
  // ===================================================

  const resetFilters = useCallback(() => {
    setFilters({
      ...DEFAULT_FILTERS,
    });

    setAppliedFilters({
      ...DEFAULT_FILTERS,
    });

    setFilterError("");

    setPage(0);

  }, []);

  // ===================================================
  // PAGINATION
  // ===================================================

  const nextPage = useCallback(() => {
    if (
      hasNext &&
      !loading &&
      !refreshing
    ) {
      setPage(
        (previous) => previous + 1
      );
    }

  }, [
    hasNext,
    loading,
    refreshing,
  ]);

  const previousPage = useCallback(() => {
    if (
      !loading &&
      !refreshing
    ) {
      setPage(
        (previous) =>
          Math.max(
            0,
            previous - 1
          )
      );
    }

  }, [
    loading,
    refreshing,
  ]);

  const changePageSize = useCallback(
    (value) => {
      const size =
        Number(value);

      if (
        Number.isInteger(size) &&
        size >= 1 &&
        size <= 100
      ) {
        setPage(0);

        setPageSize(size);
      }
    },

    []
  );

  // ===================================================
  // REFRESH
  //
  // Existing manual invoice history refresh.
  // ===================================================

  const refresh = useCallback(() => {
    return loadHistory({
      silent: true,
    });

  }, [loadHistory]);

  // ===================================================
  // UPDATED: VIEW COMPLETE INVOICE DETAILS
  //
  // GET /api/outlet/pos/invoices/{saleId}
  //
  // Retrieves the original saved invoice,
  // including historical production batches.
  //
  // IMPORTANT:
  //
  // The complete InvoiceDetailsResponse must
  // remain in invoiceDetails state.
  //
  // Do not store only response.invoice.
  //
  // Otherwise the following information
  // would be lost:
  //
  // - Packaged items.
  // - Production batch numbers.
  // - Historical batch allocations.
  // - Serving items.
  // - Original invoice totals.
  // - Financial reconciliation information.
  //
  // All existing request cancellation and
  // loading behaviour is retained.
  // ===================================================

  const openInvoice = useCallback(
    async (saleId) => {
      if (
        !enabled ||
        saleId === null ||
        saleId === undefined
      ) {
        return;
      }

      // ===============================================
      // CANCEL PREVIOUS INVOICE REQUEST
      // ===============================================

      detailsController.current?.abort();

      const controller =
        new AbortController();

      detailsController.current =
        controller;

      // ===============================================
      // RESET SELECTED INVOICE STATE
      //
      // Prevent previously opened invoice details
      // from being displayed while another invoice
      // is loading.
      // ===============================================

      setSelectedSaleId(saleId);

      setInvoiceDetails(null);

      setDetailsError("");

      setDetailsLoading(true);

      try {
        // =============================================
        // LOAD COMPLETE INVOICE DETAILS
        //
        // Updated outletInvoiceApi.js already
        // preserves the following fields:
        //
        // batchNumber
        // batchAllocations
        // =============================================

        const response =
          await getOutletInvoiceDetails(
            saleId,

            {
              signal: controller.signal,
            }
          );

        // =============================================
        // IGNORE OUTDATED REQUESTS
        // =============================================

        if (
          controller.signal.aborted ||
          detailsController.current !== controller
        ) {
          return;
        }

        // =============================================
        // NEW: NORMALIZE COMPLETE RESPONSE
        //
        // Preserve the full response instead of
        // selecting only its invoice header.
        // =============================================

        const data =
          normalizeInvoiceDetailsResponse(
            response,

            saleId
          );

        // =============================================
        // STORE COMPLETE INVOICE DETAILS
        //
        // The following remain available to
        // OutletInvoiceDetails.jsx:
        //
        // invoiceDetails.invoice
        // invoiceDetails.packagedItems
        // invoiceDetails.servingItems
        // invoiceDetails.recordedTotal
        //
        // Each packaged item retains:
        //
        // item.batchNumber
        // item.batchAllocations
        //
        // The same complete response can be passed
        // to outletInvoicePdf.js for PDF downloading
        // and printing.
        // =============================================

        setInvoiceDetails(data);

      } catch (err) {
        if (
          controller.signal.aborted ||
          detailsController.current !== controller ||
          err?.name === "AbortError"
        ) {
          return;
        }

        setDetailsError(
          getMessage(
            err,

            "Unable to load invoice details."
          )
        );

      } finally {
        if (
          !controller.signal.aborted &&
          detailsController.current === controller
        ) {
          setDetailsLoading(false);
        }
      }
    },

    [enabled]
  );

  // ===================================================
  // CLOSE INVOICE DETAILS
  //
  // Existing modal close functionality preserved.
  //
  // Clear all selected invoice information,
  // including historical batch allocations.
  // ===================================================

  const closeInvoice = useCallback(() => {
    detailsController.current?.abort();

    detailsController.current = null;

    setSelectedSaleId(null);

    setInvoiceDetails(null);

    setDetailsError("");

    setDetailsLoading(false);

  }, []);

  // ===================================================
  // RETRY INVOICE DETAILS
  //
  // Reload the complete selected invoice
  // after an unsuccessful request.
  // ===================================================

  const retryDetails = useCallback(() => {
    if (selectedSaleId !== null) {
      return openInvoice(
        selectedSaleId
      );
    }

  }, [
    selectedSaleId,
    openInvoice,
  ]);

  // ===================================================
  // CLEANUP
  //
  // Cancel outstanding requests when the hook
  // becomes disabled or the component unmounts.
  //
  // Existing cleanup functionality retained.
  // ===================================================

  useEffect(() => {
    if (!enabled) {
      closeInvoice();
    }

    return () => {
      detailsController.current?.abort();
    };

  }, [
    enabled,
    closeInvoice,
  ]);

  // ===================================================
  // RETURN STATE AND FUNCTIONS
  //
  // IMPORTANT:
  //
  // All existing returned properties and
  // function names are preserved.
  //
  // No changes to existing parent component
  // hook usage are required.
  //
  // invoiceDetails now reliably retains the
  // complete saved invoice response, including
  // production batch information.
  // ===================================================

  return {
    // ===============================================
    // FILTERS
    // ===============================================

    filters,

    appliedFilters,

    updateFilter,

    applyFilters,

    resetFilters,

    filterError,

    // ===============================================
    // INVOICE HISTORY
    // ===============================================

    invoices,

    loading,

    refreshing,

    error,

    refresh,

    // ===============================================
    // PAGINATION
    // ===============================================

    page,

    pageSize,

    totalElements,

    totalPages,

    hasNext,

    hasPrevious,

    nextPage,

    previousPage,

    changePageSize,

    // ===============================================
    // COMPLETE INVOICE DETAILS
    //
    // Includes saved batch numbers and
    // historical batch allocations.
    // ===============================================

    selectedSaleId,

    invoiceDetails,

    detailsLoading,

    detailsError,

    openInvoice,

    closeInvoice,

    retryDetails,
  };
}