import {
    useCallback,
    useEffect,
    useMemo,
    useState,
  } from "react";
  
  import {
    DEFAULT_PURCHASE_FILTERS,
    getAdminCustomerPurchaseDashboard,
    getAdminCustomerPurchaseShopHistory,
    getAdminCustomerPurchaseDetails,
  } from "../services/adminCustomerPurchaseApi";
  
  // =====================================================
  // REUSABLE READ-ONLY REQUEST HOOK
  // =====================================================
  
  function usePurchaseRequest(request, revision) {
    const [state, setState] = useState({
      request: null,
      revision: -1,
      data: null,
      loading: false,
      error: "",
    });
  
    useEffect(() => {
      if (!request) {
        return undefined;
      }
  
      const controller = new AbortController();
  
      let active = true;
  
      setState({
        request,
        revision,
        data: null,
        loading: true,
        error: "",
      });
  
      async function load() {
        try {
          const data = await request(
            controller.signal
          );
  
          if (!active) {
            return;
          }
  
          setState({
            request,
            revision,
            data,
            loading: false,
            error: "",
          });
        } catch (error) {
          if (
            !active ||
            error.name === "AbortError"
          ) {
            return;
          }
  
          setState({
            request,
            revision,
            data: null,
            loading: false,
            error:
              error.message ||
              "Unable to load customer purchase information.",
          });
        }
      }
  
      load();
  
      return () => {
        active = false;
  
        controller.abort();
      };
    }, [request, revision]);
  
    if (!request) {
      return {
        data: null,
        loading: false,
        error: "",
      };
    }
  
    // Prevent displaying a previously selected
    // customer's data when another request starts.
  
    if (
      state.request !== request ||
      state.revision !== revision
    ) {
      return {
        data: null,
        loading: true,
        error: "",
      };
    }
  
    return {
      data: state.data,
      loading: state.loading,
      error: state.error,
    };
  }
  
  // =====================================================
  // ADMIN CUSTOMER PURCHASE HOOK
  // =====================================================
  
  export default function useAdminCustomerPurchases() {
    // ===================================================
    // FILTERS
    // ===================================================
  
    const [filters, setFilters] = useState({
      ...DEFAULT_PURCHASE_FILTERS,
    });
  
    // ===================================================
    // SELECTED SHOP
    // ===================================================
  
    const [selectedShop, setSelectedShop] =
      useState(null);
  
    // ===================================================
    // SELECTED INDIVIDUAL PURCHASE
    // ===================================================
  
    const [
      selectedPurchase,
      setSelectedPurchase,
    ] = useState(null);
  
    // ===================================================
    // REFRESH REVISION
    // ===================================================
  
    const [revision, setRevision] = useState(0);
  
    // ===================================================
    // DASHBOARD REQUEST
    // ===================================================
  
    const dashboardRequest = useCallback(
      (signal) =>
        getAdminCustomerPurchaseDashboard(
          filters,
          { signal }
        ),
      [filters]
    );
  
    const dashboardState = usePurchaseRequest(
      dashboardRequest,
      revision
    );
  
    // ===================================================
    // SELECTED SHOP HISTORY REQUEST
    // ===================================================
  
    const shopHistoryRequest = useMemo(() => {
      if (!selectedShop) {
        return null;
      }
  
      return (signal) =>
        getAdminCustomerPurchaseShopHistory(
          selectedShop.sourceType,
          selectedShop.shopKey,
          { signal }
        );
    }, [selectedShop]);
  
    const shopHistoryState = usePurchaseRequest(
      shopHistoryRequest,
      revision
    );
  
    // ===================================================
    // INDIVIDUAL PURCHASE REQUEST
    // ===================================================
  
    const purchaseDetailsRequest = useMemo(() => {
      if (!selectedPurchase) {
        return null;
      }
  
      return (signal) =>
        getAdminCustomerPurchaseDetails(
          selectedPurchase.sourceType,
          selectedPurchase.purchaseId,
          { signal }
        );
    }, [selectedPurchase]);
  
    const purchaseDetailsState =
      usePurchaseRequest(
        purchaseDetailsRequest,
        revision
      );
  
    // ===================================================
    // APPLY FILTERS
    // ===================================================
  
    const applyFilters = useCallback(
      (nextFilters = {}) => {
        const normalized = {
          source: nextFilters.source || "ALL",
  
          search: String(
            nextFilters.search ?? ""
          ).trim(),
  
          from: nextFilters.from || "",
  
          to: nextFilters.to || "",
        };
  
        // Close old selections when filtering
        // to another set of customer shops.
  
        setSelectedPurchase(null);
  
        setSelectedShop(null);
  
        setFilters(normalized);
      },
      []
    );
  
    // ===================================================
    // CLEAR FILTERS
    // ===================================================
  
    const clearFilters = useCallback(() => {
      applyFilters({
        ...DEFAULT_PURCHASE_FILTERS,
      });
    }, [applyFilters]);
  
    // ===================================================
    // OPEN SHOP PURCHASE HISTORY
    // ===================================================
  
    const openShop = useCallback((shop) => {
      if (!shop?.shopKey || !shop?.sourceType) {
        return;
      }
  
      setSelectedPurchase(null);
  
      setSelectedShop({
        shopKey: shop.shopKey,
  
        sourceType: shop.sourceType,
  
        shopName: shop.shopName,
  
        customerId: shop.customerId,
  
        phone: shop.phone,
  
        address: shop.address,
      });
    }, []);
  
    // ===================================================
    // CLOSE SHOP HISTORY
    // ===================================================
  
    const closeShop = useCallback(() => {
      setSelectedPurchase(null);
  
      setSelectedShop(null);
    }, []);
  
    // ===================================================
    // OPEN INDIVIDUAL PURCHASE
    // ===================================================
  
    const openPurchase = useCallback(
      (header) => {
        if (
          header?.purchaseId === null ||
          header?.purchaseId === undefined ||
          !header?.sourceType
        ) {
          return;
        }
  
        setSelectedPurchase({
          purchaseId: header.purchaseId,
  
          sourceType: header.sourceType,
  
          referenceNumber:
            header.referenceNumber,
        });
      },
      []
    );
  
    // ===================================================
    // RETURN TO SHOP HISTORY
    // ===================================================
  
    const closePurchase = useCallback(() => {
      setSelectedPurchase(null);
    }, []);
  
    // ===================================================
    // REFRESH CURRENT DATA
    // ===================================================
  
    const refresh = useCallback(() => {
      setRevision((current) => current + 1);
    }, []);
  
    // ===================================================
    // RESULT
    // ===================================================
  
    return {
      filters,
  
      applyFilters,
  
      clearFilters,
  
      dashboard: dashboardState.data,
  
      dashboardLoading:
        dashboardState.loading,
  
      dashboardError:
        dashboardState.error,
  
      shops:
        dashboardState.data?.shops ?? [],
  
      selectedShop,
  
      openShop,
  
      closeShop,
  
      shopHistory: shopHistoryState.data,
  
      shopHistoryLoading:
        shopHistoryState.loading,
  
      shopHistoryError:
        shopHistoryState.error,
  
      selectedPurchase,
  
      openPurchase,
  
      closePurchase,
  
      purchaseDetails:
        purchaseDetailsState.data,
  
      purchaseDetailsLoading:
        purchaseDetailsState.loading,
  
      purchaseDetailsError:
        purchaseDetailsState.error,
  
      refreshing:
        dashboardState.loading ||
        shopHistoryState.loading ||
        purchaseDetailsState.loading,
  
      refresh,
    };
  }