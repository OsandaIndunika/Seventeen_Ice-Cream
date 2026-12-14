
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
  
  function nonNegativeInteger(value, fallback = 0) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return fallback;
    }
  
    const number = Number(value);
  
    return Number.isInteger(number) && number >= 0
      ? number
      : fallback;
  }
  
  function normalizeHistoryResponse(
    response,
    requestedPage,
    requestedSize
  ) {
    const data = response?.data ?? response;
  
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
  
    const metadata = data?.pagination ?? data;
  
    const totalElements = nonNegativeInteger(
      metadata?.totalElements ??
        metadata?.totalRecords ??
        metadata?.totalCount ??
        metadata?.total,
      null
    );
  
    const page = nonNegativeInteger(
      metadata?.number ?? metadata?.page,
      requestedPage
    );
  
    const size =
      nonNegativeInteger(
        metadata?.size ?? metadata?.pageSize,
        requestedSize
      ) || requestedSize;
  
    const totalPages = nonNegativeInteger(
      metadata?.totalPages,
      totalElements === null
        ? null
        : Math.ceil(totalElements / size)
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
  
  function getMessage(error, fallback) {
    return error?.message || fallback;
  }
  
  // =====================================================
  // CUSTOM HOOK
  // =====================================================
  
  export default function useOutletInvoiceHistory(
    enabled = true
  ) {
    const [filters, setFilters] = useState({
      ...DEFAULT_FILTERS,
    });
  
    const [appliedFilters, setAppliedFilters] = useState({
      ...DEFAULT_FILTERS,
    });
  
    const [page, setPage] = useState(0);
  
    const [pageSize, setPageSize] = useState(
      DEFAULT_PAGE_SIZE
    );
  
    const [invoices, setInvoices] = useState([]);
  
    const [totalElements, setTotalElements] =
      useState(null);
  
    const [totalPages, setTotalPages] =
      useState(null);
  
    const [hasNext, setHasNext] = useState(false);
  
    const [hasPrevious, setHasPrevious] =
      useState(false);
  
    const [loading, setLoading] = useState(enabled);
  
    const [refreshing, setRefreshing] =
      useState(false);
  
    const [error, setError] = useState("");
  
    const [filterError, setFilterError] = useState("");
  
    const [selectedSaleId, setSelectedSaleId] =
      useState(null);
  
    const [invoiceDetails, setInvoiceDetails] =
      useState(null);
  
    const [detailsLoading, setDetailsLoading] =
      useState(false);
  
    const [detailsError, setDetailsError] =
      useState("");
  
    const historyController = useRef(null);
  
    const detailsController = useRef(null);
  
    // ===================================================
    // LOAD INVOICE HISTORY
    // ===================================================
  
    const loadHistory = useCallback(
      async ({ silent = false } = {}) => {
        if (!enabled) {
          return;
        }
  
        historyController.current?.abort();
  
        const controller = new AbortController();
  
        historyController.current = controller;
  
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
  
          const result = normalizeHistoryResponse(
            response,
            page,
            pageSize
          );
  
          if (
            result.totalPages !== null &&
            result.totalPages > 0 &&
            page >= result.totalPages
          ) {
            setPage(result.totalPages - 1);
            return;
          }
  
          setInvoices(result.invoices);
  
          setTotalElements(result.totalElements);
  
          setTotalPages(result.totalPages);
  
          setHasNext(result.hasNext);
  
          setHasPrevious(result.hasPrevious);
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
    }, [enabled, loadHistory]);
  
    // ===================================================
    // UPDATE FILTER
    // ===================================================
  
    const updateFilter = useCallback((name, value) => {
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
    }, []);
  
    // ===================================================
    // APPLY FILTERS
    // ===================================================
  
    const applyFilters = useCallback(() => {
      const nextFilters = {
        fromDate: String(filters.fromDate || "").trim(),
  
        toDate: String(filters.toDate || "").trim(),
  
        saleId: String(filters.saleId || "").trim(),
      };
  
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
  
      if (
        nextFilters.saleId &&
        !/^[1-9]\d*$/.test(nextFilters.saleId)
      ) {
        setFilterError(
          "Please enter a valid numeric sale ID."
        );
  
        return false;
      }
  
      setFilterError("");
      setPage(0);
      setAppliedFilters(nextFilters);
  
      return true;
    }, [filters]);
  
    // ===================================================
    // CLEAR FILTERS
    // ===================================================
  
    const resetFilters = useCallback(() => {
      setFilters({ ...DEFAULT_FILTERS });
      setAppliedFilters({ ...DEFAULT_FILTERS });
      setFilterError("");
      setPage(0);
    }, []);
  
    // ===================================================
    // PAGINATION
    // ===================================================
  
    const nextPage = useCallback(() => {
      if (hasNext && !loading && !refreshing) {
        setPage((previous) => previous + 1);
      }
    }, [hasNext, loading, refreshing]);
  
    const previousPage = useCallback(() => {
      if (!loading && !refreshing) {
        setPage((previous) =>
          Math.max(0, previous - 1)
        );
      }
    }, [loading, refreshing]);
  
    const changePageSize = useCallback((value) => {
      const size = Number(value);
  
      if (
        Number.isInteger(size) &&
        size >= 1 &&
        size <= 100
      ) {
        setPage(0);
        setPageSize(size);
      }
    }, []);
  
    // ===================================================
    // REFRESH
    // ===================================================
  
    const refresh = useCallback(() => {
      return loadHistory({ silent: true });
    }, [loadHistory]);
  
    // ===================================================
    // VIEW INVOICE DETAILS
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
  
        detailsController.current?.abort();
  
        const controller = new AbortController();
  
        detailsController.current = controller;
  
        setSelectedSaleId(saleId);
        setInvoiceDetails(null);
        setDetailsError("");
        setDetailsLoading(true);
  
        try {
          const response =
            await getOutletInvoiceDetails(
              saleId,
              {
                signal: controller.signal,
              }
            );
  
          if (controller.signal.aborted) {
            return;
          }
  
          const data =
            response?.data ??
            response?.invoice ??
            response;
  
          if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data)
          ) {
            throw new Error(
              "Invalid invoice details received."
            );
          }
  
          setInvoiceDetails(data);
        } catch (err) {
          if (
            controller.signal.aborted ||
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
    // ===================================================
  
    const closeInvoice = useCallback(() => {
      detailsController.current?.abort();
  
      detailsController.current = null;
  
      setSelectedSaleId(null);
      setInvoiceDetails(null);
      setDetailsError("");
      setDetailsLoading(false);
    }, []);
  
    const retryDetails = useCallback(() => {
      if (selectedSaleId !== null) {
        return openInvoice(selectedSaleId);
      }
    }, [selectedSaleId, openInvoice]);
  
    // ===================================================
    // CLEANUP
    // ===================================================
  
    useEffect(() => {
      if (!enabled) {
        closeInvoice();
      }
  
      return () => {
        detailsController.current?.abort();
      };
    }, [enabled, closeInvoice]);
  
    // ===================================================
    // RETURN STATE AND FUNCTIONS
    // ===================================================
  
    return {
      filters,
      appliedFilters,
      updateFilter,
      applyFilters,
      resetFilters,
      filterError,
  
      invoices,
      loading,
      refreshing,
      error,
      refresh,
  
      page,
      pageSize,
      totalElements,
      totalPages,
      hasNext,
      hasPrevious,
      nextPage,
      previousPage,
      changePageSize,
  
      selectedSaleId,
      invoiceDetails,
      detailsLoading,
      detailsError,
      openInvoice,
      closeInvoice,
      retryDetails,
    };
  }
  