// =====================================================
// useAdminCashSettlement.js
//
// Custom React hook for Administrator Daily Cash
// Settlement management.
//
// Existing Sales Monitoring polling remains independent.
//
// This hook does not modify original customer sales,
// customer payments, inventory or payroll records.
// =====================================================

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
  } from "react";
  
  import {
    CASH_SETTLEMENT_REFRESH_INTERVAL,
  
    CashSettlementApiError,
  
    getCashSettlementDashboard,
  
    getCashSettlementHistory,
  
    getCashSettlementDetails,
  
    confirmCashSettlement,
  
    voidCashSettlement,
  
    createSettlementRequestKey,
  
    normalizeConfirmSettlementRequest,
  
    normalizeVoidSettlementRequest,
  
  } from "../services/adminCashSettlementApi";
  
  // =====================================================
  // CONFIGURATION
  // =====================================================
  
  const DEFAULT_HISTORY_LIMIT = 25;
  
  const MIN_REFRESH_INTERVAL = 1000;
  
  const MAX_REFRESH_INTERVAL = 60000;
  
  // =====================================================
  // ERROR MESSAGE HELPER
  // =====================================================
  
  function errorMessage(error, fallback) {
    return (
      error?.message ||
      fallback
    );
  }
  
  // =====================================================
  // AUTHORIZATION ERROR HELPER
  // =====================================================
  
  function isAuthorizationError(error) {
    return (
      error?.status === 401 ||
      error?.status === 403
    );
  }
  
  // =====================================================
  // ABORT ERROR HELPER
  // =====================================================
  
  function isAbortError(error) {
    return error?.name === "AbortError";
  }
  
  // =====================================================
  // RESOLVE REFRESH INTERVAL
  //
  // Prevent invalid refresh intervals or excessive
  // polling frequency.
  // =====================================================
  
  function resolveRefreshInterval(value) {
    const interval = Number(value);
  
    if (
      !Number.isFinite(interval) ||
      interval <= 0
    ) {
      return CASH_SETTLEMENT_REFRESH_INTERVAL;
    }
  
    return Math.min(
      MAX_REFRESH_INTERVAL,
  
      Math.max(
        MIN_REFRESH_INTERVAL,
  
        Math.trunc(interval)
      )
    );
  }
  
  // =====================================================
  // VERIFY CONFIRMATION RESPONSE
  //
  // ConfirmSettlementResponse contains a duplicate flag.
  //
  // duplicate = false:
  // Newly created settlement receipt.
  //
  // duplicate = true:
  // Previously completed identical request.
  //
  // Do not treat an unexpected response as a verified
  // successful financial operation.
  // =====================================================
  
  function validateConfirmationResponse(response) {
    if (
      !response ||
      typeof response !== "object" ||
      response.success === false ||
      typeof response.duplicate !== "boolean"
    ) {
      throw new CashSettlementApiError(
        "Unable to verify the cash settlement confirmation. Check settlement history before retrying.",
        {
          uncertain: true,
  
          code: "UNVERIFIED_CONFIRMATION",
        }
      );
    }
  
    return response;
  }
  
  // =====================================================
  // VERIFY VOID RESPONSE
  // =====================================================
  
  function validateVoidResponse(response) {
    if (
      !response ||
      typeof response !== "object" ||
      Array.isArray(response) ||
      response.success === false
    ) {
      throw new CashSettlementApiError(
        "Unable to verify the settlement reversal. Check the receipt details before continuing.",
        {
          uncertain: true,
  
          code: "UNVERIFIED_REVERSAL",
        }
      );
    }
  
    return response;
  }
  
  // =====================================================
  // MAIN CUSTOM HOOK
  //
  // OPTIONS:
  //
  // date:
  // Selected business date in YYYY-MM-DD format.
  // Null allows the backend to select today's date.
  //
  // historyLimit:
  // Number of settlement history records.
  //
  // historyOffset:
  // History pagination offset.
  //
  // enabled:
  // Enable or disable dashboard retrieval.
  //
  // polling:
  // Enable or disable automatic refresh.
  //
  // refreshInterval:
  // Optional custom refresh interval.
  //
  // The parent component controls the selected date
  // and history pagination.
  // =====================================================
  
  export function useAdminCashSettlement(
    {
      date = null,
  
      historyLimit = DEFAULT_HISTORY_LIMIT,
  
      historyOffset = 0,
  
      enabled = true,
  
      polling = true,
  
      refreshInterval =
        CASH_SETTLEMENT_REFRESH_INTERVAL,
    } = {}
  ) {
  
    // ===================================================
    // DASHBOARD STATE
    //
    // Null means no valid financial data has been loaded.
    //
    // Missing financial information must not be displayed
    // as a valid zero-value financial summary.
    // ===================================================
  
    const [dashboard, setDashboard] =
      useState(null);
  
    const [loadedQueryKey, setLoadedQueryKey] =
      useState(null);
  
    const [loading, setLoading] =
      useState(Boolean(enabled));
  
    const [refreshing, setRefreshing] =
      useState(false);
  
    const [error, setError] =
      useState("");
  
    const [errorStatus, setErrorStatus] =
      useState(null);
  
    const [lastUpdated, setLastUpdated] =
      useState(null);
  
    // ===================================================
    // FINANCIAL MUTATION STATE
    // ===================================================
  
    const [submitting, setSubmitting] =
      useState(false);
  
    const [voiding, setVoiding] =
      useState(false);
  
    const [mutationError, setMutationError] =
      useState("");
  
    const [
      mutationErrorStatus,
      setMutationErrorStatus,
    ] = useState(null);
  
    const [successMessage, setSuccessMessage] =
      useState("");
  
    const [
      lastMutationResult,
      setLastMutationResult,
    ] = useState(null);
  
    // ===================================================
    // UNCERTAIN CONFIRMATION STATE
    //
    // When a POST request times out or the connection
    // fails, the backend might already have saved it.
    //
    // Retain the complete original request.
    //
    // Retain the same UUID.
    //
    // Never automatically create a replacement request.
    // ===================================================
  
    const [
      pendingConfirmation,
      setPendingConfirmation,
    ] = useState(null);
  
    // ===================================================
    // UNCERTAIN REVERSAL STATE
    //
    // A reversal with an uncertain response must be
    // reviewed using the original settlement details.
    // ===================================================
  
    const [
      pendingVoid,
      setPendingVoid,
    ] = useState(null);
  
    // ===================================================
    // LIFECYCLE REFERENCES
    // ===================================================
  
    const mountedRef =
      useRef(false);
  
    const requestControllerRef =
      useRef(null);
  
    const requestVersionRef =
      useRef(0);
  
    const loadingRef =
      useRef(false);
  
    const mutationLockRef =
      useRef(false);
  
    const dashboardRef =
      useRef(null);
  
    const loadedQueryKeyRef =
      useRef(null);
  
    const authorizationBlockedRef =
      useRef(false);
  
    const pendingConfirmationRef =
      useRef(null);
  
    const pendingVoidRef =
      useRef(null);
  
    const refreshRef =
      useRef(null);
  
    // ===================================================
    // SELECTED QUERY IDENTITY
    //
    // Prevent an older date's response from replacing
    // the currently selected business date.
    // ===================================================
  
    const queryKey = useMemo(
      () =>
        JSON.stringify({
          date: date || null,
  
          historyLimit,
  
          historyOffset,
        }),
  
      [
        date,
  
        historyLimit,
  
        historyOffset,
      ]
    );
  
    // ===================================================
    // RESOLVED REFRESH INTERVAL
    // ===================================================
  
    const effectiveRefreshInterval =
      useMemo(
        () =>
          resolveRefreshInterval(
            refreshInterval
          ),
  
        [refreshInterval]
      );
  
    // ===================================================
    // COMPONENT LIFECYCLE
    // ===================================================
  
    useEffect(() => {
      mountedRef.current = true;
  
      return () => {
        mountedRef.current = false;
  
        requestVersionRef.current += 1;
  
        requestControllerRef.current?.abort();
  
        requestControllerRef.current = null;
  
        loadingRef.current = false;
  
        // Financial mutations are not deliberately
        // aborted here because the backend may already
        // be committing the transaction.
      };
    }, []);
  
    // ===================================================
    // CANCEL CURRENT DASHBOARD GET REQUEST
    //
    // Used when changing dates, changing pagination,
    // leaving the component or starting a mutation.
    //
    // This cancellation does not cancel financial POST
    // operations.
    // ===================================================
  
    const cancelDashboardRequest =
      useCallback(() => {
        requestVersionRef.current += 1;
  
        requestControllerRef.current?.abort();
  
        requestControllerRef.current = null;
  
        loadingRef.current = false;
      }, []);
  
    // ===================================================
    // STORE PENDING CONFIRMATION
    // ===================================================
  
    const storePendingConfirmation =
      useCallback((payload) => {
        pendingConfirmationRef.current =
          payload;
  
        if (mountedRef.current) {
          setPendingConfirmation(payload);
        }
      }, []);
  
    // ===================================================
    // STORE PENDING VOID
    // ===================================================
  
    const storePendingVoid =
      useCallback((payload) => {
        pendingVoidRef.current =
          payload;
  
        if (mountedRef.current) {
          setPendingVoid(payload);
        }
      }, []);
  
    // ===================================================
    // CLEAR DISPLAYED NOTIFICATIONS
    //
    // Does not clear unresolved financial operations.
    // ===================================================
  
    const clearMessages =
      useCallback(() => {
        if (!mountedRef.current) {
          return;
        }
  
        setMutationError("");
  
        setMutationErrorStatus(null);
  
        setSuccessMessage("");
  
      }, []);
  
    // ===================================================
    // LOAD COMPLETE CASH SETTLEMENT DASHBOARD
    //
    // All authoritative financial calculations are
    // obtained from the Spring Boot backend.
    //
    // No financial totals are independently calculated
    // by this hook.
    //
    // Polling requests are skipped while another
    // dashboard request or mutation is running.
    // ===================================================
  
    const loadDashboard = useCallback(
      async (
        {
          initial = false,
  
          force = false,
  
          silent = false,
        } = {}
      ) => {
  
        if (
          !mountedRef.current ||
          !enabled
        ) {
          return null;
        }
  
        if (mutationLockRef.current) {
          return null;
        }
  
        if (
          authorizationBlockedRef.current &&
          !force
        ) {
          return null;
        }
  
        if (loadingRef.current) {
          if (!force) {
            return null;
          }
  
          cancelDashboardRequest();
        }
  
        if (force) {
          authorizationBlockedRef.current =
            false;
        }
  
        const controller =
          new AbortController();
  
        requestControllerRef.current =
          controller;
  
        const requestVersion =
          ++requestVersionRef.current;
  
        loadingRef.current = true;
  
        const hasCurrentDashboard =
          dashboardRef.current !== null &&
          loadedQueryKeyRef.current === queryKey;
  
        if (
          initial ||
          !hasCurrentDashboard
        ) {
          setLoading(true);
  
          setRefreshing(false);
  
        } else if (!silent) {
          setRefreshing(true);
        }
  
        try {
          const response =
            await getCashSettlementDashboard({
              date,
  
              historyLimit,
  
              historyOffset,
  
              signal: controller.signal,
            });
  
          // Ignore stale or unmounted responses.
  
          if (
            !mountedRef.current ||
            controller.signal.aborted ||
            requestVersion !==
              requestVersionRef.current
          ) {
            return null;
          }
  
          dashboardRef.current =
            response;
  
          loadedQueryKeyRef.current =
            queryKey;
  
          setDashboard(response);
  
          setLoadedQueryKey(queryKey);
  
          setError("");
  
          setErrorStatus(null);
  
          authorizationBlockedRef.current =
            false;
  
          // Prefer the server-generated timestamp
          // when available and valid.
  
          const serverTimestamp =
            response.generatedAt
              ? new Date(response.generatedAt)
              : null;
  
          const validServerTimestamp =
            serverTimestamp &&
            Number.isFinite(
              serverTimestamp.getTime()
            );
  
          setLastUpdated(
            validServerTimestamp
              ? serverTimestamp
              : new Date()
          );
  
          return response;
  
        } catch (requestError) {
          if (
            isAbortError(requestError) ||
            !mountedRef.current ||
            requestVersion !==
              requestVersionRef.current
          ) {
            return null;
          }
  
          setError(
            errorMessage(
              requestError,
  
              "Unable to retrieve cash settlement information."
            )
          );
  
          setErrorStatus(
            requestError?.status ?? null
          );
  
          // Do not retain protected financial information
          // after authentication or authorization failure.
  
          if (
            isAuthorizationError(requestError)
          ) {
            authorizationBlockedRef.current =
              true;
  
            dashboardRef.current = null;
  
            loadedQueryKeyRef.current = null;
  
            setDashboard(null);
  
            setLoadedQueryKey(null);
  
            setLastUpdated(null);
  
          } else if (!hasCurrentDashboard) {
            // Do not display a previous business date's
            // financial information as the new date.
  
            dashboardRef.current = null;
  
            loadedQueryKeyRef.current = null;
  
            setDashboard(null);
  
            setLoadedQueryKey(null);
  
            setLastUpdated(null);
          }
  
          return null;
  
        } finally {
          if (
            requestVersion ===
              requestVersionRef.current
          ) {
            loadingRef.current = false;
  
            requestControllerRef.current =
              null;
  
            if (mountedRef.current) {
              setLoading(false);
  
              setRefreshing(false);
            }
          }
        }
      },
  
      [
        date,
  
        historyLimit,
  
        historyOffset,
  
        enabled,
  
        queryKey,
  
        cancelDashboardRequest,
      ]
    );
  
    // ===================================================
    // KEEP LATEST DASHBOARD LOADER
    //
    // Ensures a completed mutation refreshes the currently
    // selected date rather than an older captured date.
    // ===================================================
  
    useEffect(() => {
      refreshRef.current = loadDashboard;
    }, [loadDashboard]);
  
    // ===================================================
    // INITIAL LOAD AND DATE/PAGINATION CHANGES
    // ===================================================
  
    useEffect(() => {
      cancelDashboardRequest();
  
      authorizationBlockedRef.current =
        false;
  
      if (!enabled) {
        dashboardRef.current = null;
  
        loadedQueryKeyRef.current = null;
  
        setDashboard(null);
  
        setLoadedQueryKey(null);
  
        setLastUpdated(null);
  
        setLoading(false);
  
        setRefreshing(false);
  
        setError("");
  
        setErrorStatus(null);
  
        return;
      }
  
      // Clear the previous dashboard when the selected
      // business date or history pagination changes.
  
      if (
        loadedQueryKeyRef.current !== queryKey
      ) {
        dashboardRef.current = null;
  
        loadedQueryKeyRef.current = null;
  
        setDashboard(null);
  
        setLoadedQueryKey(null);
  
        setLastUpdated(null);
      }
  
      setError("");
  
      setErrorStatus(null);
  
      void loadDashboard({
        initial: true,
  
        force: true,
      });
  
      return () => {
        cancelDashboardRequest();
      };
  
    }, [
      enabled,
  
      queryKey,
  
      loadDashboard,
  
      cancelDashboardRequest,
    ]);
  
    // ===================================================
    // AUTOMATIC DASHBOARD REFRESH
    //
    // Default:
    //
    // Every 3000 milliseconds.
    //
    // Automatic requests stop when:
    //
    // - The component is unmounted.
    // - The enabled option is false.
    // - Polling is disabled.
    // - Browser tab is hidden.
    // - Authentication or authorization fails.
    //
    // Automatic refresh never repeats a POST request.
    // ===================================================
  
    useEffect(() => {
      if (
        !enabled ||
        !polling
      ) {
        return undefined;
      }
  
      function refreshIfVisible() {
        if (
          document.visibilityState !== "visible"
        ) {
          return;
        }
  
        if (
          mutationLockRef.current ||
          loadingRef.current ||
          authorizationBlockedRef.current
        ) {
          return;
        }
  
        void loadDashboard({
          silent: true,
        });
      }
  
      const intervalId =
        window.setInterval(
          refreshIfVisible,
  
          effectiveRefreshInterval
        );
  
      function handleVisibilityChange() {
        if (
          document.visibilityState === "visible"
        ) {
          refreshIfVisible();
        }
      }
  
      window.addEventListener(
        "focus",
  
        refreshIfVisible
      );
  
      document.addEventListener(
        "visibilitychange",
  
        handleVisibilityChange
      );
  
      return () => {
        window.clearInterval(intervalId);
  
        window.removeEventListener(
          "focus",
  
          refreshIfVisible
        );
  
        document.removeEventListener(
          "visibilitychange",
  
          handleVisibilityChange
        );
      };
  
    }, [
      enabled,
  
      polling,
  
      effectiveRefreshInterval,
  
      loadDashboard,
    ]);
  
    // ===================================================
    // MANUAL DASHBOARD REFRESH
    // ===================================================
  
    const refresh = useCallback(
      async () => {
        return loadDashboard({
          force: true,
        });
      },
  
      [loadDashboard]
    );
  
    // ===================================================
    // VERIFY FINANCIAL MUTATION IS AVAILABLE
    //
    // Prevent concurrent confirmation and reversal
    // operations from this hook.
    // ===================================================
  
    const requireMutationAvailable =
      useCallback(
        () => {
          if (
            !mountedRef.current ||
            !enabled
          ) {
            throw new CashSettlementApiError(
              "Cash settlement management is not active."
            );
          }
  
          if (mutationLockRef.current) {
            throw new CashSettlementApiError(
              "Another cash settlement operation is already in progress."
            );
          }
  
          if (authorizationBlockedRef.current) {
            throw new CashSettlementApiError(
              "Administrator authorization is required.",
              {
                status: 403,
              }
            );
          }
        },
  
        [enabled]
      );
  
    // ===================================================
    // EXECUTE CASH CONFIRMATION
    //
    // Accepts an already normalized request containing
    // its permanent request UUID.
    //
    // Used by:
    //
    // confirmSettlement()
    //
    // retryPendingConfirmation()
    // ===================================================
  
    const executeConfirmation =
      useCallback(
        async (
          requestBody,
          {
            retry = false,
          } = {}
        ) => {
  
          requireMutationAvailable();
  
          const previousPending =
            pendingConfirmationRef.current;
  
          if (pendingVoidRef.current) {
            throw new CashSettlementApiError(
              "Review the unresolved settlement reversal before confirming another cash handover."
            );
          }
  
          if (
            previousPending &&
            !retry
          ) {
            throw new CashSettlementApiError(
              "A previous confirmation is unresolved. Retry that confirmation or verify its receipt first."
            );
          }
  
          // Acquire the synchronous mutation lock.
          //
          // This protects against rapid double-clicks
          // before React state has finished updating.
  
          mutationLockRef.current = true;
  
          cancelDashboardRequest();
  
          setLoading(false);
  
          setRefreshing(false);
  
          setSubmitting(true);
  
          setMutationError("");
  
          setMutationErrorStatus(null);
  
          setSuccessMessage("");
  
          setLastMutationResult(null);
  
          let result = null;
  
          let operationError = null;
  
          try {
            const response =
              await confirmCashSettlement(
                requestBody
              );
  
            result =
              validateConfirmationResponse(
                response
              );
  
            // Successful or identical duplicate requests
            // both represent a verified settlement result.
  
            storePendingConfirmation(null);
  
            if (mountedRef.current) {
              setLastMutationResult(result);
  
              setSuccessMessage(
                result.duplicate
                  ? (
                      "This cash handover was already recorded. " +
                      "No duplicate settlement was created."
                    )
                  : (
                      result.message ||
                      "Physical cash handover recorded successfully."
                    )
              );
            }
  
          } catch (confirmationError) {
            operationError =
              confirmationError;
  
            // Keep the original UUID and exact original
            // request if the result may be uncertain.
            //
            // If this is already a retry of an uncertain
            // operation, preserve it even when the new
            // retry receives a definite error.
  
            if (
              confirmationError?.uncertain ||
              retry ||
              previousPending
            ) {
              storePendingConfirmation(
                requestBody
              );
  
            } else {
              storePendingConfirmation(null);
            }
  
            if (mountedRef.current) {
              setMutationError(
                errorMessage(
                  confirmationError,
  
                  "Unable to confirm physical cash handover."
                )
              );
  
              setMutationErrorStatus(
                confirmationError?.status ?? null
              );
            }
  
            if (
              isAuthorizationError(
                confirmationError
              )
            ) {
              authorizationBlockedRef.current =
                true;
  
              dashboardRef.current = null;
  
              loadedQueryKeyRef.current = null;
  
              if (mountedRef.current) {
                setDashboard(null);
  
                setLoadedQueryKey(null);
  
                setLastUpdated(null);
              }
            }
  
          } finally {
            mutationLockRef.current = false;
  
            if (mountedRef.current) {
              setSubmitting(false);
            }
          }
  
          // Refresh authoritative financial information
          // following a successful operation, a conflict,
          // or an uncertain result.
          //
          // Refresh failure must not turn a successful
          // financial mutation into a failed mutation.
  
          if (
            mountedRef.current &&
            !authorizationBlockedRef.current
          ) {
            await refreshRef.current?.({
              force: true,
            });
          }
  
          if (operationError) {
            throw operationError;
          }
  
          return result;
        },
  
        [
          requireMutationAvailable,
  
          cancelDashboardRequest,
  
          storePendingConfirmation,
        ]
      );
  
    // ===================================================
    // CONFIRM NEW PHYSICAL CASH HANDOVER
    //
    // payload example:
    //
    // {
    //   businessDate: "2026-12-12",
    //   sourceType: "OUTLET",
    //   outletId: 1,
    //   vehicleId: null,
    //   collectorUserId: 5,
    //   expectedOutstandingAmount: "2600.00",
    //   receivedAmount: "2600.00",
    //   finalHandover: true,
    //   remarks: "Physical cash counted and received."
    // }
    //
    // Generate a new UUID only if this is a new
    // financial operation.
    // ===================================================
  
    const confirmSettlement =
      useCallback(
        async (payload) => {
          requireMutationAvailable();
  
          if (
            pendingConfirmationRef.current
          ) {
            throw new CashSettlementApiError(
              "An earlier cash confirmation is unresolved. Review or retry that operation first."
            );
          }
  
          if (pendingVoidRef.current) {
            throw new CashSettlementApiError(
              "An earlier settlement reversal is unresolved."
            );
          }
  
          try {
            const requestBody =
              normalizeConfirmSettlementRequest({
                ...payload,
  
                requestKey:
                  payload?.requestKey ??
                  createSettlementRequestKey(),
              });
  
            return await executeConfirmation(
              requestBody
            );
  
          } catch (confirmationError) {
            if (mountedRef.current) {
              setMutationError(
                errorMessage(
                  confirmationError,
  
                  "Unable to confirm cash settlement."
                )
              );
  
              setMutationErrorStatus(
                confirmationError?.status ?? null
              );
            }
  
            throw confirmationError;
          }
        },
  
        [
          requireMutationAvailable,
  
          executeConfirmation,
        ]
      );
  
    // ===================================================
    // RETRY UNCERTAIN CASH CONFIRMATION
    //
    // Reuse:
    //
    // - Original request UUID.
    // - Original expected amount.
    // - Original received amount.
    // - Original outlet or vehicle ID.
    // - Original collector ID.
    // - Original business date.
    // - Original final handover flag.
    // - Original remarks.
    //
    // Never alter the original request body.
    //
    // The backend performs idempotency validation.
    // ===================================================
  
    const retryPendingConfirmation =
      useCallback(
        async () => {
          requireMutationAvailable();
  
          const payload =
            pendingConfirmationRef.current;
  
          if (!payload) {
            throw new CashSettlementApiError(
              "There is no unresolved cash confirmation to retry."
            );
          }
  
          return executeConfirmation(
            payload,
            {
              retry: true,
            }
          );
        },
  
        [
          requireMutationAvailable,
  
          executeConfirmation,
        ]
      );
  
    // ===================================================
    // VOID CASH SETTLEMENT
    //
    // The original receipt and allocation items are
    // preserved by the backend.
    //
    // This is an accounting correction, not a separate
    // physical cash return.
    //
    // Requires an explicit Administrator-provided reason.
    // ===================================================
  
    const voidSettlement =
      useCallback(
        async (
          settlementId,
  
          payload
        ) => {
          requireMutationAvailable();
  
          if (
            pendingConfirmationRef.current
          ) {
            throw new CashSettlementApiError(
              "Review the unresolved cash confirmation before voiding a receipt."
            );
          }
  
          if (
            pendingVoidRef.current
          ) {
            throw new CashSettlementApiError(
              "Review the previous unresolved settlement reversal first."
            );
          }
  
          const requestBody =
            normalizeVoidSettlementRequest(
              payload
            );
  
          mutationLockRef.current = true;
  
          cancelDashboardRequest();
  
          setLoading(false);
  
          setRefreshing(false);
  
          setVoiding(true);
  
          setMutationError("");
  
          setMutationErrorStatus(null);
  
          setSuccessMessage("");
  
          setLastMutationResult(null);
  
          let result = null;
  
          let operationError = null;
  
          try {
            const response =
              await voidCashSettlement(
                settlementId,
  
                requestBody
              );
  
            result =
              validateVoidResponse(response);
  
            storePendingVoid(null);
  
            if (mountedRef.current) {
              setLastMutationResult(result);
  
              setSuccessMessage(
                result.message ||
                "Cash settlement receipt voided successfully."
              );
            }
  
          } catch (voidError) {
            operationError = voidError;
  
            if (voidError?.uncertain) {
              storePendingVoid({
                settlementId:
                  String(settlementId),
  
                reason:
                  requestBody.reason,
              });
            }
  
            if (mountedRef.current) {
              setMutationError(
                errorMessage(
                  voidError,
  
                  "Unable to void cash settlement."
                )
              );
  
              setMutationErrorStatus(
                voidError?.status ?? null
              );
            }
  
            if (
              isAuthorizationError(voidError)
            ) {
              authorizationBlockedRef.current =
                true;
  
              dashboardRef.current = null;
  
              loadedQueryKeyRef.current = null;
  
              if (mountedRef.current) {
                setDashboard(null);
  
                setLoadedQueryKey(null);
  
                setLastUpdated(null);
              }
            }
  
          } finally {
            mutationLockRef.current = false;
  
            if (mountedRef.current) {
              setVoiding(false);
            }
          }
  
          if (
            mountedRef.current &&
            !authorizationBlockedRef.current
          ) {
            await refreshRef.current?.({
              force: true,
            });
          }
  
          if (operationError) {
            throw operationError;
          }
  
          return result;
        },
  
        [
          requireMutationAvailable,
  
          cancelDashboardRequest,
  
          storePendingVoid,
        ]
      );
  
    // ===================================================
    // REVIEW AND CLEAR UNCERTAIN CONFIRMATION
    //
    // Only call after the Administrator has verified
    // the original operation through settlement history
    // or backend records.
    //
    // Clearing local state does not reverse or delete
    // any saved settlement.
    // ===================================================
  
    const clearPendingConfirmation =
      useCallback(
        (
          {
            verified = false,
          } = {}
        ) => {
  
          if (mutationLockRef.current) {
            throw new CashSettlementApiError(
              "A financial operation is currently in progress."
            );
          }
  
          if (
            pendingConfirmationRef.current &&
            verified !== true
          ) {
            throw new CashSettlementApiError(
              "Verify the original settlement result before clearing the pending confirmation."
            );
          }
  
          storePendingConfirmation(null);
  
          if (mountedRef.current) {
            setMutationError("");
  
            setMutationErrorStatus(null);
          }
        },
  
        [storePendingConfirmation]
      );
  
    // ===================================================
    // REVIEW AND CLEAR UNCERTAIN REVERSAL
    //
    // The caller must first inspect the receipt status.
    //
    // The original reversal may have succeeded even
    // if the frontend did not receive its response.
    // ===================================================
  
    const clearPendingVoid =
      useCallback(
        (
          {
            verified = false,
          } = {}
        ) => {
  
          if (mutationLockRef.current) {
            throw new CashSettlementApiError(
              "A financial operation is currently in progress."
            );
          }
  
          if (
            pendingVoidRef.current &&
            verified !== true
          ) {
            throw new CashSettlementApiError(
              "Verify the original receipt status before clearing the pending reversal."
            );
          }
  
          storePendingVoid(null);
  
          if (mountedRef.current) {
            setMutationError("");
  
            setMutationErrorStatus(null);
          }
        },
  
        [storePendingVoid]
      );
  
    // ===================================================
    // LOAD CASH SETTLEMENT HISTORY
    //
    // Independent history date range and pagination.
    //
    // The caller can provide an AbortSignal for modal
    // or history page request cancellation.
    // ===================================================
  
    const loadHistory =
      useCallback(
        async (
          {
            fromDate = null,
  
            toDate = null,
  
            limit = DEFAULT_HISTORY_LIMIT,
  
            offset = 0,
  
            signal,
          } = {}
        ) => {
  
          return getCashSettlementHistory({
            fromDate,
  
            toDate,
  
            limit,
  
            offset,
  
            signal,
          });
        },
  
        []
      );
  
    // ===================================================
    // LOAD INDIVIDUAL SETTLEMENT DETAILS
    //
    // Used by CashSettlementDetails.jsx.
    //
    // Retrieves the original receipt and associated
    // cash allocation items.
    // ===================================================
  
    const loadSettlementDetails =
      useCallback(
        async (
          settlementId,
  
          {
            signal,
          } = {}
        ) => {
  
          return getCashSettlementDetails(
            settlementId,
  
            {
              signal,
            }
          );
        },
  
        []
      );
  
    // ===================================================
    // CURRENT DASHBOARD RESPONSE
    //
    // Hide a previous business date's data immediately
    // when a different date is selected.
    // ===================================================
  
    const currentDashboard =
      enabled &&
      loadedQueryKey === queryKey
        ? dashboard
        : null;
  
    // ===================================================
    // DERIVED DASHBOARD INFORMATION
    //
    // Keep backend-calculated monetary amounts unchanged.
    //
    // Do not treat missing financial values as zero.
    // ===================================================
  
    const summary =
      currentDashboard?.summary ??
      null;
  
    const sources = useMemo(
      () =>
        Array.isArray(
          currentDashboard?.sources
        )
          ? currentDashboard.sources
          : [],
  
      [currentDashboard]
    );
  
    const history =
      currentDashboard?.history ??
      null;
  
    const businessDate =
      currentDashboard?.businessDate ??
      summary?.businessDate ??
      date ??
      null;
  
    const currency =
      currentDashboard?.currency ??
      summary?.currency ??
      "LKR";
  
    // ===================================================
    // DERIVED PENDING SOURCES
    //
    // Preserve all backend settlement statuses.
    //
    // Do not independently recalculate cash shortages
    // or outstanding financial amounts.
    // ===================================================
  
    const pendingSources = useMemo(
      () =>
        sources.filter((source) => {
          const status = String(
            source?.status ?? ""
          ).toUpperCase();
  
          return [
            "PENDING",
  
            "PARTIALLY_SETTLED",
  
            "SHORTAGE",
  
            "EXCESS",
  
            "RECONCILIATION_REQUIRED",
          ].includes(status);
        }),
  
      [sources]
    );
  
    // ===================================================
    // DERIVED FINANCIAL SUMMARY VALUES
    //
    // These are aliases for the backend values.
    //
    // No additional financial aggregation.
    // ===================================================
  
    const totalCashCollected =
      summary?.totalCashCollected ??
      null;
  
    const totalCashReceived =
      summary?.totalCashReceived ??
      null;
  
    const outletCashCollected =
      summary?.outletCashCollected ??
      null;
  
    const vehicleCashCollected =
      summary?.vehicleCashCollected ??
      null;
  
    const outletCashReceived =
      summary?.outletCashReceived ??
      null;
  
    const vehicleCashReceived =
      summary?.vehicleCashReceived ??
      null;
  
    const outstandingAmount =
      summary?.totalOutstandingAmount ??
      null;
  
    const pendingAmount =
      summary?.totalPendingAmount ??
      null;
  
    const shortageAmount =
      summary?.totalShortageAmount ??
      null;
  
    const excessAmount =
      summary?.totalExcessAmount ??
      null;
  
    const allocatedAmount =
      summary?.totalAllocatedAmount ??
      null;
  
    const receivedTodayAmount =
      summary?.receivedTodayAmount ??
      null;
  
    const settlementPercentage =
      summary?.settlementPercentage ??
      null;
  
    // ===================================================
    // DASHBOARD STATUS
    // ===================================================
  
    const mutating =
      submitting ||
      voiding;
  
    const hasData =
      currentDashboard !== null;
  
    const isStale =
      hasData &&
      Boolean(error);
  
    const hasUncertainConfirmation =
      pendingConfirmation !== null;
  
    const hasUncertainVoid =
      pendingVoid !== null;
  
    const hasUnresolvedMutation =
      hasUncertainConfirmation ||
      hasUncertainVoid;
  
    const isAuthorizationBlocked =
      errorStatus === 401 ||
      errorStatus === 403 ||
      mutationErrorStatus === 401 ||
      mutationErrorStatus === 403;
  
    // ===================================================
    // CAN PERFORM A NEW FINANCIAL MUTATION
    //
    // Disable new financial operations when:
    //
    // - Current dashboard information is unavailable.
    // - Initial financial data is loading.
    // - Current financial information is stale.
    // - Another operation is running.
    // - A previous financial operation is unresolved.
    // - Administrator authorization has failed.
    //
    // Individual source availability and outstanding
    // amounts must also be checked by the table/modal
    // and ultimately by the backend.
    // ===================================================
  
    const canMutate =
      enabled &&
      hasData &&
      !loading &&
      !mutating &&
      !isStale &&
      !hasUnresolvedMutation &&
      !isAuthorizationBlocked;
  
    // ===================================================
    // RETURN COMPLETE HOOK INTERFACE
    //
    // Used by:
    //
    // AdminCashSettlement.jsx
    // CashSettlementSummary.jsx
    // CashSettlementTable.jsx
    // CashSettlementModal.jsx
    // CashSettlementHistory.jsx
    // CashSettlementDetails.jsx
    // ===================================================
  
    return {
  
      // ===============================================
      // MAIN DASHBOARD INFORMATION
      // ===============================================
  
      data: currentDashboard,
  
      dashboard: currentDashboard,
  
      summary,
  
      sources,
  
      pendingSources,
  
      history,
  
      businessDate,
  
      currency,
  
      // ===============================================
      // FINANCIAL SUMMARY ALIASES
      // ===============================================
  
      totalCashCollected,
  
      totalCashReceived,
  
      outletCashCollected,
  
      vehicleCashCollected,
  
      outletCashReceived,
  
      vehicleCashReceived,
  
      outstandingAmount,
  
      pendingAmount,
  
      shortageAmount,
  
      excessAmount,
  
      allocatedAmount,
  
      receivedTodayAmount,
  
      settlementPercentage,
  
      // ===============================================
      // DASHBOARD REQUEST STATUS
      // ===============================================
  
      loading,
  
      refreshing,
  
      error,
  
      errorStatus,
  
      lastUpdated:
        hasData
          ? lastUpdated
          : null,
  
      hasData,
  
      isStale,
  
      // ===============================================
      // FINANCIAL OPERATION STATUS
      // ===============================================
  
      submitting,
  
      confirming: submitting,
  
      voiding,
  
      mutating,
  
      canMutate,
  
      mutationError,
  
      mutationErrorStatus,
  
      successMessage,
  
      lastMutationResult,
  
      isAuthorizationBlocked,
  
      // ===============================================
      // UNCERTAIN FINANCIAL OPERATION STATE
      // ===============================================
  
      pendingConfirmation,
  
      pendingVoid,
  
      hasUncertainConfirmation,
  
      hasUncertainVoid,
  
      hasUnresolvedMutation,
  
      // ===============================================
      // DASHBOARD OPERATIONS
      // ===============================================
  
      refresh,
  
      refreshDashboard: refresh,
  
      reload: refresh,
  
      // ===============================================
      // CASH CONFIRMATION OPERATIONS
      // ===============================================
  
      confirmSettlement,
  
      retryPendingConfirmation,
  
      clearPendingConfirmation,
  
      // ===============================================
      // CASH SETTLEMENT REVERSAL
      // ===============================================
  
      voidSettlement,
  
      clearPendingVoid,
  
      // ===============================================
      // HISTORY AND RECEIPT DETAILS
      // ===============================================
  
      loadHistory,
  
      loadSettlementDetails,
  
      // ===============================================
      // NOTIFICATION MANAGEMENT
      // ===============================================
  
      clearMessages,
  
      // ===============================================
      // POLLING INFORMATION
      // ===============================================
  
      pollingEnabled:
        Boolean(enabled && polling),
  
      refreshInterval:
        effectiveRefreshInterval,
    };
  }
  
  // =====================================================
  // DEFAULT EXPORT
  // =====================================================
  
  export default useAdminCashSettlement;