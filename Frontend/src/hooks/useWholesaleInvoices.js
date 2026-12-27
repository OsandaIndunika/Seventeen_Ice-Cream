// src/hooks/useWholesaleInvoices.js

import {
    useCallback,
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import {
    getWholesaleInvoices,
    getWholesaleInvoiceSummary,
    getWholesaleInvoiceDetails,
  } from "../services/wholesaleInvoiceApi";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  // Optional automatic refreshing.
  //
  // Disabled by default to avoid unnecessary
  // Supabase database requests.
  //
  // Can be enabled by WholesaleInvoices.jsx.
  
  const DEFAULT_REFRESH_INTERVAL = 30000;
  
  // =====================================================
  // ERROR HELPERS
  // =====================================================
  
  function errorMessage(error, fallback) {
    if (
      typeof error?.message === "string" &&
      error.message.trim()
    ) {
      return error.message;
    }
  
    return fallback;
  }
  
  function isAbortError(error) {
    return error?.name === "AbortError";
  }
  
  function isAuthorizationError(error) {
    return (
      error?.status === 401 ||
      error?.status === 403
    );
  }
  
  // =====================================================
  // VALIDATE ORDER ID
  // =====================================================
  
  function validOrderId(value) {
    if (
      typeof value !== "number" &&
      typeof value !== "string"
    ) {
      return false;
    }
  
    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value)
    ) {
      return false;
    }
  
    return /^[1-9]\d*$/.test(
      String(value).trim()
    );
  }
  
  // =====================================================
  // WHOLESALE INVOICE HOOK
  // =====================================================
  
  export function useWholesaleInvoices({
    enabled = true,
    autoRefresh = false,
    refreshInterval = DEFAULT_REFRESH_INTERVAL,
  } = {}) {
    // ===================================================
    // INVOICE HISTORY
    // ===================================================
  
    const [invoices, setInvoices] = useState([]);
  
    const [summary, setSummary] = useState(null);
  
    // ===================================================
    // LOADING AND REFRESH STATES
    // ===================================================
  
    const [loading, setLoading] = useState(enabled);
  
    const [refreshing, setRefreshing] =
      useState(false);
  
    const [error, setError] = useState("");
  
    const [lastUpdated, setLastUpdated] =
      useState(null);
  
    // ===================================================
    // SELECTED INVOICE DETAILS
    // ===================================================
  
    const [selectedInvoice, setSelectedInvoice] =
      useState(null);
  
    const [selectedOrderId, setSelectedOrderId] =
      useState(null);
  
    const [detailsLoading, setDetailsLoading] =
      useState(false);
  
    const [detailsError, setDetailsError] =
      useState("");
  
    // ===================================================
    // REQUEST REFERENCES
    //
    // Prevent:
    //
    // - Outdated responses overwriting new data.
    // - Duplicate simultaneous requests.
    // - State updates after component unmount.
    // ===================================================
  
    const mountedRef = useRef(false);
  
    const historyControllerRef = useRef(null);
  
    const detailsControllerRef = useRef(null);
  
    const selectedOrderIdRef = useRef(null);
  
    const hasLoadedRef = useRef(false);
  
    // ===================================================
    // CLEAR SELECTED INVOICE
    // ===================================================
  
    const closeInvoice = useCallback(() => {
      detailsControllerRef.current?.abort();
  
      detailsControllerRef.current = null;
  
      selectedOrderIdRef.current = null;
  
      setSelectedOrderId(null);
  
      setSelectedInvoice(null);
  
      setDetailsLoading(false);
  
      setDetailsError("");
    }, []);
  
    // ===================================================
    // CLEAR ALL PRIVATE INVOICE INFORMATION
    //
    // Used when authentication expires or
    // access is denied.
    // ===================================================
  
    const clearInvoiceData = useCallback(() => {
      hasLoadedRef.current = false;
  
      setInvoices([]);
  
      setSummary(null);
  
      setLastUpdated(null);
  
      closeInvoice();
    }, [closeInvoice]);
  
    // ===================================================
    // LOAD INVOICE HISTORY AND SUMMARY
    //
    // Financial summary is retrieved directly
    // from the backend.
    //
    // Do not calculate confirmed payments using
    // the original recorded payment status.
    //
    // Do not calculate payment amounts using
    // current wholesale product prices.
    // ===================================================
  
    const loadInvoices = useCallback(
      async ({ background = false } = {}) => {
        if (!enabled || !mountedRef.current) {
          return null;
        }
  
        // Automatic refreshing must not interrupt
        // an existing invoice history request.
  
        if (
          background &&
          historyControllerRef.current
        ) {
          return null;
        }
  
        historyControllerRef.current?.abort();
  
        const controller = new AbortController();
  
        historyControllerRef.current = controller;
  
        const initialLoad = !hasLoadedRef.current;
  
        if (initialLoad) {
          setLoading(true);
          setRefreshing(false);
        } else {
          setRefreshing(true);
        }
  
        setError("");
  
        const isCurrentRequest = () =>
          mountedRef.current &&
          !controller.signal.aborted &&
          historyControllerRef.current === controller;
  
        try {
          // Load invoice history and summary
          // concurrently.
  
          const [invoiceData, summaryData] =
            await Promise.all([
              getWholesaleInvoices({
                signal: controller.signal,
              }),
  
              getWholesaleInvoiceSummary({
                signal: controller.signal,
              }),
            ]);
  
          if (!isCurrentRequest()) {
            return null;
          }
  
          // Preserve the exact backend values.
  
          setInvoices(invoiceData);
  
          setSummary(summaryData);
  
          hasLoadedRef.current = true;
  
          setLastUpdated(new Date());
  
          return {
            invoices: invoiceData,
            summary: summaryData,
          };
        } catch (requestError) {
          if (
            isAbortError(requestError) ||
            !isCurrentRequest()
          ) {
            return null;
          }
  
          // Cancel the other request if either
          // history or summary retrieval fails.
  
          controller.abort();
  
          if (isAuthorizationError(requestError)) {
            clearInvoiceData();
          }
  
          // Existing successfully loaded information
          // is retained for ordinary network failures.
  
          setError(
            errorMessage(
              requestError,
              "Unable to retrieve wholesale invoices."
            )
          );
  
          return null;
        } finally {
          if (
            mountedRef.current &&
            historyControllerRef.current === controller
          ) {
            historyControllerRef.current = null;
  
            setLoading(false);
  
            setRefreshing(false);
          }
        }
      },
  
      [enabled, clearInvoiceData]
    );
  
    // ===================================================
    // LOAD INDIVIDUAL INVOICE
    //
    // Always retrieve individual invoice details
    // from the authenticated backend.
    //
    // Do not assume the list response contains
    // complete invoice product information.
    // ===================================================
  
    const loadInvoiceDetails = useCallback(
      async (orderId) => {
        if (!enabled || !mountedRef.current) {
          return null;
        }
  
        if (!validOrderId(orderId)) {
          setDetailsError(
            "Invalid wholesale order ID."
          );
  
          return null;
        }
  
        const normalizedOrderId =
          String(orderId).trim();
  
        // Cancel previously selected invoice request.
  
        detailsControllerRef.current?.abort();
  
        const controller = new AbortController();
  
        detailsControllerRef.current = controller;
  
        selectedOrderIdRef.current =
          normalizedOrderId;
  
        setSelectedOrderId(normalizedOrderId);
  
        setSelectedInvoice(null);
  
        setDetailsLoading(true);
  
        setDetailsError("");
  
        const isCurrentRequest = () =>
          mountedRef.current &&
          !controller.signal.aborted &&
          detailsControllerRef.current === controller &&
          selectedOrderIdRef.current ===
            normalizedOrderId;
  
        try {
          const invoice =
            await getWholesaleInvoiceDetails(
              normalizedOrderId,
              {
                signal: controller.signal,
              }
            );
  
          if (!isCurrentRequest()) {
            return null;
          }
  
          setSelectedInvoice(invoice);
  
          return invoice;
        } catch (requestError) {
          if (
            isAbortError(requestError) ||
            !isCurrentRequest()
          ) {
            return null;
          }
  
          setSelectedInvoice(null);
  
          if (requestError?.status === 401) {
            clearInvoiceData();
  
            setError(
              errorMessage(
                requestError,
                "Please log in again."
              )
            );
          } else {
            setDetailsError(
              errorMessage(
                requestError,
                "Unable to retrieve invoice details."
              )
            );
          }
  
          return null;
        } finally {
          if (
            mountedRef.current &&
            detailsControllerRef.current === controller
          ) {
            detailsControllerRef.current = null;
  
            setDetailsLoading(false);
          }
        }
      },
  
      [enabled, clearInvoiceData]
    );
  
    // ===================================================
    // MANUAL REFRESH
    //
    // Refreshes:
    //
    // 1. Invoice history.
    // 2. Invoice summary.
    // 3. Currently selected invoice, if applicable.
    //
    // Newly confirmed cash, bank transfer and
    // cheque payments are retrieved from Spring Boot.
    // ===================================================
  
    const refreshInvoices = useCallback(async () => {
      const result = await loadInvoices();
  
      if (
        !result ||
        !mountedRef.current
      ) {
        return null;
      }
  
      const currentOrderId =
        selectedOrderIdRef.current;
  
      if (
        currentOrderId &&
        !detailsControllerRef.current
      ) {
        await loadInvoiceDetails(currentOrderId);
      }
  
      return result;
    }, [
      loadInvoices,
      loadInvoiceDetails,
    ]);
  
    // ===================================================
    // REFRESH SELECTED INVOICE ONLY
    // ===================================================
  
    const refreshSelectedInvoice =
      useCallback(async () => {
        const currentOrderId =
          selectedOrderIdRef.current;
  
        if (!currentOrderId) {
          return null;
        }
  
        return loadInvoiceDetails(
          currentOrderId
        );
      }, [loadInvoiceDetails]);
  
    // ===================================================
    // INITIAL DATA LOADING
    //
    // Also supports React StrictMode cleanup.
    // ===================================================
  
    useEffect(() => {
      mountedRef.current = true;
  
      if (enabled) {
        void loadInvoices();
      } else {
        clearInvoiceData();
  
        setLoading(false);
  
        setRefreshing(false);
  
        setError("");
      }
  
      return () => {
        mountedRef.current = false;
  
        historyControllerRef.current?.abort();
  
        detailsControllerRef.current?.abort();
  
        historyControllerRef.current = null;
  
        detailsControllerRef.current = null;
  
        selectedOrderIdRef.current = null;
      };
    }, [
      enabled,
      loadInvoices,
      clearInvoiceData,
    ]);
  
    // ===================================================
    // OPTIONAL AUTOMATIC REFRESH
    //
    // Disabled by default.
    //
    // Refreshes only while the page is visible.
    //
    // Prevents excessive database connections
    // when the browser tab is inactive.
    // ===================================================
  
    useEffect(() => {
      if (!enabled || !autoRefresh) {
        return undefined;
      }
  
      const configuredInterval =
        Number(refreshInterval);
  
      const interval =
        Number.isFinite(configuredInterval)
          ? Math.max(10000, configuredInterval)
          : DEFAULT_REFRESH_INTERVAL;
  
      const timer = window.setInterval(() => {
        if (
          document.visibilityState === "visible"
        ) {
          void loadInvoices({
            background: true,
          });
        }
      }, interval);
  
      return () => {
        window.clearInterval(timer);
      };
    }, [
      enabled,
      autoRefresh,
      refreshInterval,
      loadInvoices,
    ]);
  
    // ===================================================
    // CLEAR ERROR MESSAGES
    // ===================================================
  
    const clearError = useCallback(() => {
      setError("");
    }, []);
  
    const clearDetailsError = useCallback(() => {
      setDetailsError("");
    }, []);
  
    // ===================================================
    // PUBLIC HOOK RESPONSE
    //
    // Used by:
    //
    // WholesaleInvoices.jsx
    // WholesaleInvoiceSummaryCards.jsx
    // WholesaleInvoiceDetails.jsx
    //
    // No example values or financial calculator.
    // ===================================================
  
    return {
      // Invoice history.
  
      invoices,
  
      summary,
  
      loading,
  
      refreshing,
  
      error,
  
      lastUpdated,
  
      hasInvoices: invoices.length > 0,
  
      invoiceCount: invoices.length,
  
      // Individual invoice details.
  
      selectedInvoice,
  
      selectedOrderId,
  
      detailsLoading,
  
      detailsError,
  
      // Actions.
  
      loadInvoices,
  
      refreshInvoices,
  
      loadInvoiceDetails,
  
      openInvoice: loadInvoiceDetails,
  
      closeInvoice,
  
      refreshSelectedInvoice,
  
      clearError,
  
      clearDetailsError,
    };
  }
  
  export default useWholesaleInvoices;