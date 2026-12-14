import {
    useCallback,
    useEffect,
    useRef,
    useState,
  } from "react";
  
  import {
    getAdminSalesDashboard,
  
    SALES_MONITORING_REFRESH_INTERVAL,
  
    DEFAULT_RECENT_LIMIT,
  } from "../services/adminSalesMonitoringApi";
  
  // =====================================================
  // CONNECTION STATUS
  // =====================================================
  
  export const SALES_MONITORING_CONNECTION_STATUS = {
    CONNECTING: "CONNECTING",
  
    CONNECTED: "CONNECTED",
  
    DISCONNECTED: "DISCONNECTED",
  
    OFFLINE: "OFFLINE",
  
    PAUSED: "PAUSED",
  
    SUSPENDED: "SUSPENDED",
  
    AUTH_REQUIRED: "AUTH_REQUIRED",
  
    DISABLED: "DISABLED",
  };
  
  // =====================================================
  // INITIAL BROWSER VISIBILITY
  // =====================================================
  
  function getPageVisibility() {
    return (
      typeof document === "undefined" ||
      !document.hidden
    );
  }
  
  // =====================================================
  // INITIAL BROWSER CONNECTION
  // =====================================================
  
  function getBrowserConnection() {
    return (
      typeof navigator === "undefined" ||
      navigator.onLine
    );
  }
  
  // =====================================================
  // AUTHENTICATION ERROR CHECK
  // =====================================================
  
  function isAuthenticationError(error) {
    return (
      error?.status === 401 ||
      error?.status === 403
    );
  }
  
  // =====================================================
  // ABORTED REQUEST CHECK
  // =====================================================
  
  function isAbortedRequest(error) {
    return error?.name === "AbortError";
  }
  
  // =====================================================
  // MAIN SALES MONITORING HOOK
  //
  // Usage:
  //
  // useAdminSalesMonitoring({
  //   date,
  //   fromDate,
  //   toDate,
  //   recentLimit: 25,
  //   enabled: true,
  //   autoRefresh: true
  // });
  //
  // The selected dates are supplied by the parent
  // AdminSalesMonitoring.jsx component.
  //
  // Existing backend default dates are supported
  // if no date parameters are provided.
  // =====================================================
  
  export function useAdminSalesMonitoring({
    date,
  
    businessDate,
  
    fromDate,
  
    toDate,
  
    recentLimit = DEFAULT_RECENT_LIMIT,
  
    enabled = true,
  
    autoRefresh: initialAutoRefresh = true,
  
    refreshInterval =
      SALES_MONITORING_REFRESH_INTERVAL,
  } = {}) {
    const selectedDate =
      date ?? businessDate ?? null;
  
    // ===================================================
    // DASHBOARD DATA
    // ===================================================
  
    const [dashboard, setDashboard] =
      useState(null);
  
    const [dataKey, setDataKey] =
      useState(null);
  
    // ===================================================
    // LOADING AND ERROR STATES
    // ===================================================
  
    const [loading, setLoading] =
      useState(Boolean(enabled));
  
    const [refreshing, setRefreshing] =
      useState(false);
  
    const [error, setError] =
      useState("");
  
    const [errorStatus, setErrorStatus] =
      useState(null);
  
    // ===================================================
    // CONNECTION STATES
    // ===================================================
  
    const [connected, setConnected] =
      useState(false);
  
    const [lastUpdated, setLastUpdated] =
      useState(null);
  
    const [lastSuccessfulRefresh, setLastSuccessfulRefresh] =
      useState(null);
  
    const [autoRefresh, setAutoRefresh] =
      useState(initialAutoRefresh);
  
    const [authenticationRequired, setAuthenticationRequired] =
      useState(false);
  
    const [browserOnline, setBrowserOnline] =
      useState(getBrowserConnection);
  
    const [pageVisible, setPageVisible] =
      useState(getPageVisibility);
  
    // ===================================================
    // REQUEST REFERENCES
    // ===================================================
  
    const mountedRef = useRef(false);
  
    const requestRef = useRef(null);
  
    const authBlockedRef = useRef(false);
  
    const onlineRef = useRef(
      getBrowserConnection()
    );
  
    const enabledRef = useRef(
      Boolean(enabled)
    );
  
    const currentRequestKey = JSON.stringify([
      selectedDate,
  
      fromDate ?? null,
  
      toDate ?? null,
  
      recentLimit,
    ]);
  
    // ===================================================
    // VALIDATE POLLING INTERVAL
    //
    // Prevent accidental excessive API requests.
    // Default remains three seconds.
    // ===================================================
  
    const intervalMs =
      Number.isFinite(Number(refreshInterval)) &&
      Number(refreshInterval) >= 1000
  
        ? Math.min(
            Number(refreshInterval),
            60000
          )
  
        : SALES_MONITORING_REFRESH_INTERVAL;
  
    // ===================================================
    // TRACK WHETHER MONITORING IS ENABLED
    // ===================================================
  
    useEffect(() => {
      enabledRef.current =
        Boolean(enabled);
    }, [enabled]);
  
    // ===================================================
    // SYNCHRONIZE EXTERNAL AUTO-REFRESH PREFERENCE
    // ===================================================
  
    useEffect(() => {
      setAutoRefresh(
        Boolean(initialAutoRefresh)
      );
    }, [initialAutoRefresh]);
  
    // ===================================================
    // CANCEL CURRENT REQUEST
    // ===================================================
  
    const cancelRequest = useCallback(() => {
      const activeRequest =
        requestRef.current;
  
      requestRef.current = null;
  
      activeRequest?.controller.abort();
    }, []);
  
    // ===================================================
    // LOAD COMPLETE DASHBOARD
    //
    // manual = true allows retry after a 401/403
    // response, for example after the JWT is renewed.
    //
    // Automatic polling will remain blocked until
    // an authenticated request succeeds.
    // ===================================================
  
    const loadDashboard = useCallback(
      async ({ manual = false } = {}) => {
        if (
          !mountedRef.current ||
          !enabled ||
          !enabledRef.current
        ) {
          return null;
        }
  
        // Do not create overlapping requests.
  
        if (requestRef.current) {
          return null;
        }
  
        // Stop background polling after an auth error.
  
        if (
          authBlockedRef.current &&
          !manual
        ) {
          return null;
        }
  
        if (!onlineRef.current) {
          setConnected(false);
  
          setError(
            "Your internet connection is unavailable."
          );
  
          setLoading(false);
  
          return null;
        }
  
        const controller =
          new AbortController();
  
        const activeRequest = {
          controller,
  
          key: currentRequestKey,
        };
  
        requestRef.current =
          activeRequest;
  
        setRefreshing(true);
  
        // ===============================================
        // CHECK REQUEST STILL BELONGS TO CURRENT COMPONENT
        // ===============================================
  
        function isCurrentRequest() {
          return (
            mountedRef.current &&
            requestRef.current === activeRequest &&
            enabledRef.current
          );
        }
  
        try {
          const response =
            await getAdminSalesDashboard(
              {
                date: selectedDate,
  
                fromDate,
  
                toDate,
  
                recentLimit,
              },
  
              {
                signal: controller.signal,
              }
            );
  
          if (
            !isCurrentRequest() ||
            controller.signal.aborted
          ) {
            return null;
          }
  
          // =============================================
          // SAVE THE LATEST SUCCESSFUL DASHBOARD
          // =============================================
  
          setDashboard(response);
  
          setDataKey(currentRequestKey);
  
          setLastUpdated(
            response.generatedAt || null
          );
  
          setLastSuccessfulRefresh(
            new Date().toISOString()
          );
  
          setConnected(true);
  
          setError("");
  
          setErrorStatus(null);
  
          setAuthenticationRequired(false);
  
          authBlockedRef.current = false;
  
          return response;
        } catch (requestError) {
          if (
            !isCurrentRequest() ||
            controller.signal.aborted ||
            isAbortedRequest(requestError)
          ) {
            return null;
          }
  
          setConnected(false);
  
          setError(
            requestError?.message ||
            "Unable to retrieve sales monitoring information."
          );
  
          setErrorStatus(
            requestError?.status ?? null
          );
  
          // =============================================
          // SECURITY: REMOVE DATA AFTER AUTHENTICATION
          // OR AUTHORIZATION FAILURE
          // =============================================
  
          if (
            isAuthenticationError(requestError)
          ) {
            authBlockedRef.current = true;
  
            setAuthenticationRequired(true);
  
            setDashboard(null);
  
            setDataKey(null);
  
            setLastUpdated(null);
  
            setLastSuccessfulRefresh(null);
          }
  
          // Temporary server/network errors preserve
          // previously retrieved data for the same dates.
  
          return null;
        } finally {
          if (
            requestRef.current === activeRequest
          ) {
            requestRef.current = null;
  
            if (mountedRef.current) {
              setRefreshing(false);
  
              setLoading(false);
            }
          }
        }
      },
  
      [
        enabled,
  
        selectedDate,
  
        fromDate,
  
        toDate,
  
        recentLimit,
  
        currentRequestKey,
      ]
    );
  
    // ===================================================
    // INITIAL LOAD AND REPORTING DATE CHANGES
    //
    // Previous requests are aborted.
    //
    // Historical data from a different date range
    // must not appear under the newly selected dates.
    // ===================================================
  
    useEffect(() => {
      mountedRef.current = true;
  
      setDashboard(null);
  
      setDataKey(null);
  
      setLastUpdated(null);
  
      setLastSuccessfulRefresh(null);
  
      setConnected(false);
  
      setRefreshing(false);
  
      setError("");
  
      setErrorStatus(null);
  
      setLoading(
        Boolean(
          enabled &&
          !authBlockedRef.current
        )
      );
  
      if (
        enabled &&
        !authBlockedRef.current
      ) {
        loadDashboard();
      }
  
      return () => {
        mountedRef.current = false;
  
        cancelRequest();
      };
    }, [
      enabled,
  
      loadDashboard,
  
      cancelRequest,
    ]);
  
    // ===================================================
    // BROWSER CONNECTION AND VISIBILITY EVENTS
    // ===================================================
  
    useEffect(() => {
      function handleVisibilityChange() {
        setPageVisible(
          getPageVisibility()
        );
      }
  
      function handleOnline() {
        onlineRef.current = true;
  
        setBrowserOnline(true);
      }
  
      function handleOffline() {
        onlineRef.current = false;
  
        setBrowserOnline(false);
  
        setConnected(false);
  
        cancelRequest();
  
        setRefreshing(false);
  
        setLoading(false);
  
        if (enabledRef.current) {
          setError(
            "Your internet connection is unavailable. " +
            "Displayed information may be outdated."
          );
        }
      }
  
      document.addEventListener(
        "visibilitychange",
  
        handleVisibilityChange
      );
  
      window.addEventListener(
        "online",
  
        handleOnline
      );
  
      window.addEventListener(
        "offline",
  
        handleOffline
      );
  
      return () => {
        document.removeEventListener(
          "visibilitychange",
  
          handleVisibilityChange
        );
  
        window.removeEventListener(
          "online",
  
          handleOnline
        );
  
        window.removeEventListener(
          "offline",
  
          handleOffline
        );
      };
    }, [cancelRequest]);
  
    // ===================================================
    // AUTOMATIC THREE-SECOND POLLING
    //
    // Polling only operates when:
    //
    // 1. Monitoring is enabled.
    // 2. Automatic refresh is enabled.
    // 3. Browser is online.
    // 4. Browser tab is visible.
    // 5. Authentication has not failed.
    //
    // An unfinished request causes the next polling
    // tick to be skipped.
    // ===================================================
  
    useEffect(() => {
      if (
        !enabled ||
        !autoRefresh ||
        !browserOnline ||
        !pageVisible ||
        authenticationRequired
      ) {
        return;
      }
  
      const interval =
        window.setInterval(
          () => {
            loadDashboard();
          },
  
          intervalMs
        );
  
      return () => {
        window.clearInterval(interval);
      };
    }, [
      enabled,
  
      autoRefresh,
  
      browserOnline,
  
      pageVisible,
  
      authenticationRequired,
  
      intervalMs,
  
      loadDashboard,
    ]);
  
    // ===================================================
    // IMMEDIATE REFRESH AFTER:
    //
    // - Returning to visible browser tab.
    // - Reconnecting to the network.
    // - Resuming automatic refresh.
    //
    // Overlapping requests remain prevented.
    // ===================================================
  
    useEffect(() => {
      if (
        enabled &&
        autoRefresh &&
        browserOnline &&
        pageVisible &&
        !authenticationRequired
      ) {
        loadDashboard();
      }
    }, [
      enabled,
  
      autoRefresh,
  
      browserOnline,
  
      pageVisible,
  
      authenticationRequired,
  
      loadDashboard,
    ]);
  
    // ===================================================
    // MANUAL DASHBOARD REFRESH
    // ===================================================
  
    const refresh = useCallback(() => {
      return loadDashboard({
        manual: true,
      });
    }, [loadDashboard]);
  
    // ===================================================
    // RETRY AFTER ERROR
    // ===================================================
  
    const retry = useCallback(() => {
      return loadDashboard({
        manual: true,
      });
    }, [loadDashboard]);
  
    // ===================================================
    // PAUSE AUTOMATIC REFRESH
    // ===================================================
  
    const pauseAutoRefresh =
      useCallback(() => {
        setAutoRefresh(false);
      }, []);
  
    // ===================================================
    // RESUME AUTOMATIC REFRESH
    // ===================================================
  
    const resumeAutoRefresh =
      useCallback(() => {
        setAutoRefresh(true);
      }, []);
  
    // ===================================================
    // TOGGLE AUTOMATIC REFRESH
    // ===================================================
  
    const toggleAutoRefresh =
      useCallback(() => {
        setAutoRefresh(
          (previous) => !previous
        );
      }, []);
  
    // ===================================================
    // PROTECT AGAINST STALE FILTER RESULTS
    // ===================================================
  
    const currentDashboard =
      enabled &&
      dataKey === currentRequestKey &&
      !authenticationRequired
  
        ? dashboard
  
        : null;
  
    const hasData =
      Boolean(currentDashboard);
  
    const isLoading =
      Boolean(
        enabled &&
        !hasData &&
        !authenticationRequired &&
        (
          loading ||
          refreshing ||
          (
            dataKey !== currentRequestKey &&
            !error
          )
        )
      );
  
    // ===================================================
    // CONNECTION STATUS
    // ===================================================
  
    let connectionStatus;
  
    if (!enabled) {
      connectionStatus =
        SALES_MONITORING_CONNECTION_STATUS.DISABLED;
  
    } else if (authenticationRequired) {
      connectionStatus =
        SALES_MONITORING_CONNECTION_STATUS.AUTH_REQUIRED;
  
    } else if (!browserOnline) {
      connectionStatus =
        SALES_MONITORING_CONNECTION_STATUS.OFFLINE;
  
    } else if (!autoRefresh) {
      connectionStatus =
        SALES_MONITORING_CONNECTION_STATUS.PAUSED;
  
    } else if (!pageVisible) {
      connectionStatus =
        SALES_MONITORING_CONNECTION_STATUS.SUSPENDED;
  
    } else if (connected && hasData) {
      connectionStatus =
        SALES_MONITORING_CONNECTION_STATUS.CONNECTED;
  
    } else if (refreshing || isLoading) {
      connectionStatus =
        SALES_MONITORING_CONNECTION_STATUS.CONNECTING;
  
    } else {
      connectionStatus =
        SALES_MONITORING_CONNECTION_STATUS.DISCONNECTED;
    }
  
    const live =
      connectionStatus ===
      SALES_MONITORING_CONNECTION_STATUS.CONNECTED;
  
    const isStale =
      hasData &&
      (
        !connected ||
        !browserOnline ||
        Boolean(error) ||
        !autoRefresh ||
        !pageVisible
      );
  
    // ===================================================
    // RETURN DASHBOARD DATA AND CONTROLS
    // ===================================================
  
    return {
      // Complete response.
  
      dashboard: currentDashboard,
  
      data: currentDashboard,
  
      // Individual response fields.
  
      summary:
        currentDashboard?.summary ?? null,
  
      dailySales:
        currentDashboard?.dailySales ?? [],
  
      hourlyCashCollections:
        currentDashboard?.hourlyCashCollections ?? [],
  
      outletSales:
        currentDashboard?.outletSales ?? [],
  
      vehicleSales:
        currentDashboard?.vehicleSales ?? [],
  
      recentCashCollections:
        currentDashboard?.recentCashCollections ?? [],
  
      // Server reporting information.
  
      businessDate:
        currentDashboard?.businessDate ??
        selectedDate,
  
      fromDate:
        currentDashboard?.fromDate ??
        fromDate ??
        null,
  
      toDate:
        currentDashboard?.toDate ??
        toDate ??
        null,
  
      timeZone:
        currentDashboard?.timeZone ??
        "Asia/Colombo",
  
      generatedAt:
        currentDashboard?.generatedAt ??
        null,
  
      // Request state.
  
      loading: isLoading,
  
      isLoading,
  
      refreshing:
        enabled && refreshing,
  
      isRefreshing:
        enabled && refreshing,
  
      error,
  
      errorStatus,
  
      hasError: Boolean(error),
  
      hasData,
  
      isStale,
  
      // Authentication state.
  
      authenticationRequired,
  
      // Connection state.
  
      connected:
        enabled &&
        connected &&
        hasData,
  
      connectionStatus,
  
      live,
  
      isLive: live,
  
      browserOnline,
  
      pageVisible,
  
      // Refresh information.
  
      lastUpdated:
        hasData ? lastUpdated : null,
  
      lastSuccessfulRefresh:
        hasData ? lastSuccessfulRefresh : null,
  
      refreshInterval: intervalMs,
  
      updateMode: "POLLING",
  
      // Automatic refresh controls.
  
      autoRefresh,
  
      setAutoRefresh,
  
      pauseAutoRefresh,
  
      resumeAutoRefresh,
  
      toggleAutoRefresh,
  
      // Request controls.
  
      refresh,
  
      refreshDashboard: refresh,
  
      retry,
  
      reload: refresh,
    };
  }
  
  // =====================================================
  // DEFAULT EXPORT
  // =====================================================
  
  export default useAdminSalesMonitoring;