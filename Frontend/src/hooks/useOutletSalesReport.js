
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
  } from "react";
  
  import {
    getOutletSalesDashboard,
  
    getColomboToday,
  
    shiftReportDate,
  
    getDefaultOutletReportRange,
  
    validateOutletReportDateRange,
  
    normalizeReportSortBy,
  
    normalizeReportLimit,
  
    normalizeReportCategory,
  
    OUTLET_REPORT_SORT_BY,
  
    OUTLET_REPORT_CATEGORY,
  
    OUTLET_REPORT_TIME_ZONE,
  
    DEFAULT_PRODUCT_LIMIT,
  } from "../services/outletSalesReportApi";
  
  // =====================================================
  // REPORT DATE PRESETS
  // =====================================================
  
  export const OUTLET_REPORT_PRESETS =
    Object.freeze({
      TODAY: "TODAY",
  
      YESTERDAY: "YESTERDAY",
  
      LAST_7_DAYS: "LAST_7_DAYS",
  
      LAST_30_DAYS: "LAST_30_DAYS",
  
      THIS_MONTH: "THIS_MONTH",
  
      LAST_MONTH: "LAST_MONTH",
  
      CUSTOM: "CUSTOM",
    });
  
  // =====================================================
  // DEFAULT FILTERS
  // =====================================================
  
  function createDefaultFilters() {
    const range =
      getDefaultOutletReportRange();
  
    return {
      ...range,
  
      preset:
        OUTLET_REPORT_PRESETS.THIS_MONTH,
  
      sortBy:
        OUTLET_REPORT_SORT_BY.QUANTITY,
  
      productLimit:
        DEFAULT_PRODUCT_LIMIT,
    };
  }
  
  // =====================================================
  // DATE PRESET HELPERS
  // =====================================================
  
  function getPresetRange(preset) {
    const today =
      getColomboToday();
  
    switch (preset) {
      case OUTLET_REPORT_PRESETS.TODAY:
        return {
          fromDate: today,
          toDate: today,
        };
  
      case OUTLET_REPORT_PRESETS.YESTERDAY: {
        const yesterday =
          shiftReportDate(
            today,
            -1
          );
  
        return {
          fromDate: yesterday,
          toDate: yesterday,
        };
      }
  
      case OUTLET_REPORT_PRESETS.LAST_7_DAYS:
        return {
          fromDate:
            shiftReportDate(
              today,
              -6
            ),
  
          toDate:
            today,
        };
  
      case OUTLET_REPORT_PRESETS.LAST_30_DAYS:
        return {
          fromDate:
            shiftReportDate(
              today,
              -29
            ),
  
          toDate:
            today,
        };
  
      case OUTLET_REPORT_PRESETS.THIS_MONTH:
        return getDefaultOutletReportRange();
  
      case OUTLET_REPORT_PRESETS.LAST_MONTH: {
        const firstDayOfCurrentMonth =
          `${today.slice(0, 7)}-01`;
  
        const lastDayOfPreviousMonth =
          shiftReportDate(
            firstDayOfCurrentMonth,
            -1
          );
  
        return {
          fromDate:
            `${lastDayOfPreviousMonth.slice(0, 7)}-01`,
  
          toDate:
            lastDayOfPreviousMonth,
        };
      }
  
      default:
        throw new Error(
          "Invalid date range preset."
        );
    }
  }
  
  // =====================================================
  // RESPONSE VALIDATION
  // =====================================================
  
  function requireObject(value, label) {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value)
    ) {
      throw new Error(
        `Invalid ${label} response received from server.`
      );
    }
  
    return value;
  }
  
  function requireArray(value, label) {
    if (!Array.isArray(value)) {
      throw new Error(
        `Invalid ${label} response received from server.`
      );
    }
  
    if (
      value.some(
        (item) =>
          !item ||
          typeof item !== "object" ||
          Array.isArray(item)
      )
    ) {
      throw new Error(
        `Invalid record found in ${label}.`
      );
    }
  
    return value;
  }
  
  function nullableNumber(value) {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      typeof value === "boolean" ||
      String(value).trim() === ""
    ) {
      return null;
    }
  
    const number =
      Number(value);
  
    return Number.isFinite(number)
      ? number
      : null;
  }
  
  // =====================================================
  // NORMALIZE PRODUCT RANKING RECORD
  //
  // Missing monetary values remain null.
  // Do not convert missing values into zero.
  // =====================================================
  
  function normalizeRankingItem(item) {
    return {
      ...item,
  
      rank:
        nullableNumber(
          item.rank
        ),
  
      itemType:
        item.itemType ??
        null,
  
      itemId:
        item.itemId ??
        null,
  
      itemName:
        item.itemName ??
        item.productName ??
        item.servingOptionName ??
        item.name ??
        null,
  
      productSize:
        item.productSize ??
        null,
  
      flavours:
        item.flavours ??
        item.flavour ??
        null,
  
      cornType:
        item.cornType ??
        item.coneType ??
        null,
  
      scoopCount:
        nullableNumber(
          item.scoopCount
        ),
  
      totalQuantitySold:
        nullableNumber(
          item.totalQuantitySold ??
          item.quantitySold
        ),
  
      totalSalesRevenue:
        nullableNumber(
          item.totalSalesRevenue ??
          item.salesRevenue
        ),
  
      billCount:
        nullableNumber(
          item.billCount
        ),
    };
  }
  
  // =====================================================
  // NORMALIZE PRODUCT RANKING LIST
  // =====================================================
  
  function normalizeRankingList(value, label) {
    return requireArray(
      value,
      label
    ).map(
      normalizeRankingItem
    );
  }
  
  // =====================================================
  // NORMALIZE SALES DASHBOARD RESPONSE
  //
  // Preserves the backend summary and daily sales
  // fields so existing report components can use
  // the actual recorded values.
  // =====================================================
  
  function normalizeDashboardResponse(response) {
    const data =
      requireObject(
        response?.data ??
        response,
        "sales dashboard"
      );
  
    const outlet =
      requireObject(
        data.outlet,
        "outlet"
      );
  
    const summary =
      requireObject(
        data.summary,
        "sales summary"
      );
  
    const dailySales =
      requireArray(
        data.dailySales,
        "daily sales"
      );
  
    const bestSellingProducts =
      normalizeRankingList(
        data.bestSellingProducts,
        "best-selling products"
      );
  
    const bestSellingPackagedProducts =
      normalizeRankingList(
        data.bestSellingPackagedProducts,
        "best-selling packaged products"
      );
  
    const bestSellingServingProducts =
      normalizeRankingList(
        data.bestSellingServingProducts,
        "best-selling serving products"
      );
  
    return {
      ...data,
  
      outlet,
  
      summary,
  
      dailySales,
  
      bestSellingProducts,
  
      bestSellingPackagedProducts,
  
      bestSellingServingProducts,
  
      fromDate:
        data.fromDate ??
        null,
  
      toDate:
        data.toDate ??
        null,
  
      generatedAt:
        data.generatedAt ??
        null,
  
      timeZone:
        data.timeZone ??
        OUTLET_REPORT_TIME_ZONE,
    };
  }
  
  // =====================================================
  // FILTER VALIDATION
  // =====================================================
  
  function validateFilters(filters) {
    const range =
      validateOutletReportDateRange(
        filters.fromDate,
        filters.toDate
      );
  
    return {
      ...filters,
  
      ...range,
  
      sortBy:
        normalizeReportSortBy(
          filters.sortBy
        ),
  
      productLimit:
        normalizeReportLimit(
          filters.productLimit
        ),
    };
  }
  
  // =====================================================
  // OPTIONAL HOOK CONFIGURATION
  //
  // Supports:
  //
  // useOutletSalesReport()
  //
  // useOutletSalesReport(true)
  //
  // useOutletSalesReport({
  //   enabled: true,
  //   autoRefreshMs: 30000
  // })
  // =====================================================
  
  function normalizeHookOptions(options) {
    if (typeof options === "boolean") {
      return {
        enabled: options,
  
        autoRefreshMs: 0,
      };
    }
  
    return {
      enabled:
        options?.enabled !== false,
  
      autoRefreshMs:
        options?.autoRefreshMs ?? 0,
    };
  }
  
  // =====================================================
  // MAIN CUSTOM HOOK
  // =====================================================
  
  export default function useOutletSalesReport(
    options = {}
  ) {
    const {
      enabled,
      autoRefreshMs,
    } = normalizeHookOptions(options);
  
    // ===================================================
    // FILTER STATES
    // ===================================================
  
    const [
      filters,
      setFilters,
    ] = useState(
      createDefaultFilters
    );
  
    const [
      appliedFilters,
      setAppliedFilters,
    ] = useState(
      createDefaultFilters
    );
  
    const [
      selectedCategory,
      setSelectedCategory,
    ] = useState(
      OUTLET_REPORT_CATEGORY.ALL
    );
  
    const [
      filterError,
      setFilterError,
    ] = useState("");
  
    // ===================================================
    // REPORT STATES
    // ===================================================
  
    const [
      report,
      setReport,
    ] = useState(null);
  
    const [
      loading,
      setLoading,
    ] = useState(enabled);
  
    const [
      refreshing,
      setRefreshing,
    ] = useState(false);
  
    const [
      error,
      setError,
    ] = useState("");
  
    const [
      lastUpdated,
      setLastUpdated,
    ] = useState(null);
  
    const [
      isStale,
      setIsStale,
    ] = useState(false);
  
    // ===================================================
    // REQUEST MANAGEMENT
    // ===================================================
  
    const requestController =
      useRef(null);
  
    const requestInProgress =
      useRef(false);
  
    const latestRequestId =
      useRef(0);
  
    const reportRef =
      useRef(null);
  
    // ===================================================
    // LOAD COMPLETE SALES REPORT
    // ===================================================
  
    const loadReport = useCallback(
      async ({
        silent = false,
        skipIfBusy = false,
      } = {}) => {
        if (!enabled) {
          return null;
        }
  
        if (
          skipIfBusy &&
          requestInProgress.current
        ) {
          return null;
        }
  
        // Cancel any previous report request.
  
        requestController.current?.abort();
  
        const controller =
          new AbortController();
  
        requestController.current =
          controller;
  
        const requestId =
          ++latestRequestId.current;
  
        requestInProgress.current =
          true;
  
        const hasExistingReport =
          Boolean(reportRef.current);
  
        const backgroundRefresh =
          silent && hasExistingReport;
  
        setLoading(
          !backgroundRefresh
        );
  
        setRefreshing(
          backgroundRefresh
        );
  
        setError("");
  
        if (!backgroundRefresh) {
          reportRef.current = null;
  
          setReport(null);
  
          setLastUpdated(null);
  
          setIsStale(false);
        }
  
        try {
          const validatedFilters =
            validateFilters(
              appliedFilters
            );
  
          // The preset is for frontend use only.
          // It is not sent to the backend.
  
          const response =
            await getOutletSalesDashboard(
              {
                fromDate:
                  validatedFilters.fromDate,
  
                toDate:
                  validatedFilters.toDate,
  
                sortBy:
                  validatedFilters.sortBy,
  
                productLimit:
                  validatedFilters.productLimit,
              },
              {
                signal:
                  controller.signal,
              }
            );
  
          if (
            controller.signal.aborted ||
            requestId !== latestRequestId.current
          ) {
            return null;
          }
  
          const normalized =
            normalizeDashboardResponse(
              response
            );
  
          // Reject mismatched report ranges when
          // the backend provides its actual range.
  
          if (
            normalized.fromDate &&
            normalized.fromDate !==
              validatedFilters.fromDate
          ) {
            throw new Error(
              "The returned report has an unexpected start date."
            );
          }
  
          if (
            normalized.toDate &&
            normalized.toDate !==
              validatedFilters.toDate
          ) {
            throw new Error(
              "The returned report has an unexpected end date."
            );
          }
  
          reportRef.current =
            normalized;
  
          setReport(
            normalized
          );
  
          setLastUpdated(
            new Date().toISOString()
          );
  
          setIsStale(false);
  
          return normalized;
  
        } catch (err) {
          if (
            controller.signal.aborted ||
            err?.name === "AbortError" ||
            requestId !== latestRequestId.current
          ) {
            return null;
          }
  
          setError(
            err?.message ||
            "Unable to load outlet sales reports."
          );
  
          // Do not preserve restricted information
          // after authorization failures.
  
          if (
            err?.status === 401 ||
            err?.status === 403 ||
            !backgroundRefresh
          ) {
            reportRef.current =
              null;
  
            setReport(null);
  
            setLastUpdated(null);
  
            setIsStale(false);
          } else {
            // Existing report remains visible
            // after a temporary refresh failure.
  
            setIsStale(true);
          }
  
          return null;
  
        } finally {
          if (
            requestId === latestRequestId.current
          ) {
            requestInProgress.current =
              false;
  
            if (!controller.signal.aborted) {
              setLoading(false);
  
              setRefreshing(false);
            }
          }
        }
      },
      [
        enabled,
        appliedFilters,
      ]
    );
  
    // ===================================================
    // INITIAL LOAD AND APPLIED FILTER CHANGES
    // ===================================================
  
    useEffect(() => {
      if (!enabled) {
        requestController.current?.abort();
  
        latestRequestId.current += 1;
  
        requestInProgress.current =
          false;
  
        reportRef.current =
          null;
  
        setReport(null);
  
        setLoading(false);
  
        setRefreshing(false);
  
        setError("");
  
        setLastUpdated(null);
  
        setIsStale(false);
  
        return;
      }
  
      loadReport();
  
      return () => {
        requestController.current?.abort();
  
        latestRequestId.current += 1;
  
        requestInProgress.current =
          false;
      };
    }, [
      enabled,
      loadReport,
    ]);
  
    // ===================================================
    // OPTIONAL AUTOMATIC REFRESH
    //
    // Disabled by default.
    // Minimum refresh interval: 15 seconds.
    //
    // Does not refresh hidden browser tabs.
    // Does not overlap report requests.
    // ===================================================
  
    useEffect(() => {
      const interval =
        Number(autoRefreshMs);
  
      if (
        !enabled ||
        !Number.isFinite(interval) ||
        interval < 15000 ||
        interval > 2147483647
      ) {
        return;
      }
  
      const timer =
        window.setInterval(() => {
          if (
            document.visibilityState !==
            "visible"
          ) {
            return;
          }
  
          loadReport({
            silent: true,
  
            skipIfBusy: true,
          });
        }, interval);
  
      return () => {
        window.clearInterval(
          timer
        );
      };
    }, [
      enabled,
      autoRefreshMs,
      loadReport,
    ]);
  
    // ===================================================
    // UPDATE FILTER FIELD
    // ===================================================
  
    const updateFilter = useCallback(
      (name, value) => {
        const allowedFields = [
          "fromDate",
          "toDate",
          "sortBy",
          "productLimit",
        ];
  
        if (
          !allowedFields.includes(name)
        ) {
          return;
        }
  
        setFilterError("");
  
        setFilters((previous) => ({
          ...previous,
  
          [name]: value,
  
          preset:
            name === "fromDate" ||
            name === "toDate"
              ? OUTLET_REPORT_PRESETS.CUSTOM
              : previous.preset,
        }));
      },
      []
    );
  
    // ===================================================
    // APPLY CUSTOM FILTERS
    // ===================================================
  
    const applyFilters = useCallback(() => {
      try {
        const next =
          validateFilters({
            ...filters,
  
            fromDate:
              String(
                filters.fromDate ?? ""
              ).trim(),
  
            toDate:
              String(
                filters.toDate ?? ""
              ).trim(),
          });
  
        setFilterError("");
  
        setFilters(next);
  
        setAppliedFilters(next);
  
        return true;
      } catch (err) {
        setFilterError(
          err?.message ||
          "Invalid report filters."
        );
  
        return false;
      }
    }, [filters]);
  
    // ===================================================
    // CHANGE DATE PRESET
    //
    // Presets are applied immediately.
    // Custom date inputs require Apply Filters.
    // ===================================================
  
    const changePreset = useCallback(
      (preset) => {
        const nextPreset =
          String(preset)
            .trim()
            .toUpperCase();
  
        if (
          nextPreset ===
          OUTLET_REPORT_PRESETS.CUSTOM
        ) {
          setFilters((previous) => ({
            ...previous,
  
            preset:
              OUTLET_REPORT_PRESETS.CUSTOM,
          }));
  
          setFilterError("");
  
          return true;
        }
  
        try {
          const range =
            getPresetRange(
              nextPreset
            );
  
          const next =
            validateFilters({
              ...filters,
  
              ...range,
  
              preset:
                nextPreset,
            });
  
          setFilters(next);
  
          setAppliedFilters(next);
  
          setFilterError("");
  
          return true;
        } catch (err) {
          setFilterError(
            err?.message ||
            "Unable to change report date range."
          );
  
          return false;
        }
      },
      [filters]
    );
  
    // ===================================================
    // CHANGE PRODUCT RANKING SORT
    //
    // QUANTITY or REVENUE
    //
    // Keeps currently applied date range.
    // ===================================================
  
    const changeSortBy = useCallback(
      (value) => {
        try {
          const sortBy =
            normalizeReportSortBy(
              value
            );
  
          setFilters((previous) => ({
            ...previous,
  
            sortBy,
          }));
  
          setAppliedFilters(
            (previous) =>
              previous.sortBy === sortBy
                ? previous
                : {
                    ...previous,
  
                    sortBy,
                  }
          );
  
          setFilterError("");
  
          return true;
        } catch (err) {
          setFilterError(
            err?.message ||
            "Invalid ranking option."
          );
  
          return false;
        }
      },
      []
    );
  
    // ===================================================
    // CHANGE PRODUCT LIMIT
    // ===================================================
  
    const changeProductLimit = useCallback(
      (value) => {
        try {
          const productLimit =
            normalizeReportLimit(
              value
            );
  
          setFilters((previous) => ({
            ...previous,
  
            productLimit,
          }));
  
          setAppliedFilters(
            (previous) =>
              previous.productLimit === productLimit
                ? previous
                : {
                    ...previous,
  
                    productLimit,
                  }
          );
  
          setFilterError("");
  
          return true;
        } catch (err) {
          setFilterError(
            err?.message ||
            "Invalid product limit."
          );
  
          return false;
        }
      },
      []
    );
  
    // ===================================================
    // CHANGE PRODUCT CATEGORY
    //
    // Category selection uses the already loaded
    // category-specific ranking arrays.
    //
    // No additional API request is necessary.
    // ===================================================
  
    const changeCategory = useCallback(
      (value) => {
        try {
          const category =
            normalizeReportCategory(
              value
            );
  
          setSelectedCategory(
            category
          );
  
          return true;
        } catch (err) {
          setFilterError(
            err?.message ||
            "Invalid product category."
          );
  
          return false;
        }
      },
      []
    );
  
    // ===================================================
    // RESET FILTERS
    // ===================================================
  
    const resetFilters = useCallback(() => {
      const next =
        createDefaultFilters();
  
      setFilters(next);
  
      setAppliedFilters(next);
  
      setSelectedCategory(
        OUTLET_REPORT_CATEGORY.ALL
      );
  
      setFilterError("");
    }, []);
  
    // ===================================================
    // REFRESH CURRENT REPORT
    //
    // Preserves existing applied dates and filters.
    // ===================================================
  
    const refresh = useCallback(() => {
      return loadReport({
        silent: true,
  
        skipIfBusy: true,
      });
    }, [loadReport]);
  
    // ===================================================
    // RETRY AFTER API ERROR
    // ===================================================
  
    const retry = useCallback(() => {
      return loadReport({
        silent:
          Boolean(reportRef.current),
  
        skipIfBusy: true,
      });
    }, [loadReport]);
  
    // ===================================================
    // DERIVED OUTLET INFORMATION
    // ===================================================
  
    const outlet =
      report?.outlet ??
      null;
  
    const summary =
      report?.summary ??
      null;
  
    const dailySales = useMemo(
      () => report?.dailySales ?? [],
      [report]
    );
  
    // ===================================================
    // PRODUCT RANKINGS
    // ===================================================
  
    const bestSellingProducts = useMemo(
      () =>
        report?.bestSellingProducts ??
        [],
      [report]
    );
  
    const bestSellingPackagedProducts =
      useMemo(
        () =>
          report?.bestSellingPackagedProducts ??
          [],
        [report]
      );
  
    const bestSellingServingProducts =
      useMemo(
        () =>
          report?.bestSellingServingProducts ??
          [],
        [report]
      );
  
    // ===================================================
    // SELECTED CATEGORY RANKINGS
    //
    // Keep the backend ranking order.
    // Do not combine and re-rank limited arrays.
    // ===================================================
  
    const visibleProducts = useMemo(() => {
      switch (selectedCategory) {
        case OUTLET_REPORT_CATEGORY.PACKAGED:
          return (
            bestSellingPackagedProducts
          );
  
        case OUTLET_REPORT_CATEGORY.SERVING:
          return (
            bestSellingServingProducts
          );
  
        default:
          return (
            bestSellingProducts
          );
      }
    }, [
      selectedCategory,
  
      bestSellingProducts,
  
      bestSellingPackagedProducts,
  
      bestSellingServingProducts,
    ]);
  
    // ===================================================
    // UNSAVED FILTER CHANGES
    // ===================================================
  
    const hasUnappliedFilters =
      filters.fromDate !==
        appliedFilters.fromDate ||
  
      filters.toDate !==
        appliedFilters.toDate ||
  
      filters.sortBy !==
        appliedFilters.sortBy ||
  
      String(filters.productLimit) !==
        String(appliedFilters.productLimit);
  
    // ===================================================
    // DATA AVAILABILITY
    //
    // No report is different from a report
    // containing zero sales.
    // ===================================================
  
    const hasReport =
      report !== null;
  
    const busy =
      loading || refreshing;
  
    const generatedAt =
      report?.generatedAt ??
      null;
  
    const timeZone =
      report?.timeZone ??
      OUTLET_REPORT_TIME_ZONE;
  
    // ===================================================
    // RETURN HOOK STATE AND FUNCTIONS
    // ===================================================
  
    return {
      // Configuration
  
      enabled,
  
      timeZone,
  
      presets:
        OUTLET_REPORT_PRESETS,
  
      sortOptions:
        OUTLET_REPORT_SORT_BY,
  
      categories:
        OUTLET_REPORT_CATEGORY,
  
      // Filters
  
      filters,
  
      appliedFilters,
  
      filterError,
  
      hasUnappliedFilters,
  
      selectedCategory,
  
      updateFilter,
  
      applyFilters,
  
      resetFilters,
  
      changePreset,
  
      changeSortBy,
  
      changeProductLimit,
  
      changeCategory,
  
      // Complete report
  
      report:
        enabled ? report : null,
  
      dashboard:
        enabled ? report : null,
  
      hasReport:
        enabled && hasReport,
  
      // Report information
  
      outlet:
        enabled ? outlet : null,
  
      summary:
        enabled ? summary : null,
  
      dailySales:
        enabled ? dailySales : [],
  
      // Product rankings
  
      bestSellingProducts:
        enabled ? bestSellingProducts : [],
  
      bestSellingPackagedProducts:
        enabled
          ? bestSellingPackagedProducts
          : [],
  
      bestSellingServingProducts:
        enabled
          ? bestSellingServingProducts
          : [],
  
      visibleProducts:
        enabled ? visibleProducts : [],
  
      // Request state
  
      loading,
  
      refreshing,
  
      busy,
  
      error,
  
      isStale,
  
      // Report timestamps
  
      generatedAt,
  
      lastUpdated,
  
      // Request actions
  
      refresh,
  
      retry,
  
      reload:
        refresh,
    };
  }
  
  // =====================================================
  // NAMED EXPORT
  // =====================================================
  
  export {
    useOutletSalesReport,
  };
  