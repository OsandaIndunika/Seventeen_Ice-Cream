const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/$/, "");
  
  const RAW_MATERIAL_API =
    `${API_BASE}/api/admin/raw-materials`;
  
  export const MAX_BILL_SIZE =
    10 * 1024 * 1024;
  
  // =====================================================
  // AUTHENTICATION
  // =====================================================
  
  function getToken() {
    try {
      const raw =
        sessionStorage.getItem("seventeen_auth") ||
        localStorage.getItem("seventeen_auth");
  
      const auth = JSON.parse(raw || "null");
  
      return String(
        auth?.token ||
        auth?.accessToken ||
        auth?.jwt ||
        auth?.user?.token ||
        auth?.user?.accessToken ||
        auth?.user?.jwt ||
        ""
      )
        .trim()
        .replace(/^Bearer\s+/i, "")
        .trim();
  
    } catch {
      return "";
    }
  }
  
  // =====================================================
  // API ERROR HELPER
  // =====================================================
  
  function apiError(message, status = 0, data = null) {
    const error = new Error(message);
  
    error.status = status;
    error.data = data;
  
    return error;
  }
  
  // =====================================================
  // COMMON API REQUEST
  // =====================================================
  
  async function request(
    path,
    options = {},
    responseType = "json"
  ) {
    const token = getToken();
  
    if (!token) {
      throw apiError(
        "Authentication required. Please log in again.",
        401
      );
    }
  
    let response;
  
    try {
      response = await fetch(
        `${RAW_MATERIAL_API}${path}`,
        {
          ...options,
  
          cache: "no-store",
  
          headers: {
            Accept:
              responseType === "blob"
                ? "*/*"
                : "application/json",
  
            ...(options.headers || {}),
  
            Authorization: `Bearer ${token}`,
          },
        }
      );
  
    } catch {
      throw apiError(
        "Cannot connect to the Spring Boot server."
      );
    }
  
    if (!response.ok) {
      let data = null;
  
      try {
        const raw = await response.text();
  
        try {
          data = JSON.parse(raw);
        } catch {
          data = raw;
        }
  
      } catch {
        // The HTTP status remains available.
      }
  
      let message =
        data?.detail ||
        data?.message ||
        data?.error ||
        `Raw material request failed (${response.status}).`;
  
      if (response.status === 401) {
        message =
          "Your login session has expired. Please log in again.";
      }
  
      if (response.status === 403) {
        message =
          "Administrator permission is required.";
      }
  
      if (response.status === 413) {
        message =
          "The supplier bill exceeds the permitted upload size.";
      }
  
      throw apiError(
        message,
        response.status,
        data
      );
    }
  
    if (responseType === "blob") {
      return response.blob();
    }
  
    try {
      return await response.json();
  
    } catch {
      throw apiError(
        "Invalid response received from the raw material API."
      );
    }
  }
  
  // =====================================================
  // CREATE RAW MATERIAL PURCHASE
  //
  // Do not manually set Content-Type when using FormData.
  // The browser generates the multipart boundary.
  // =====================================================
  
  export async function createPurchase(
    purchase,
    bill = null
  ) {
    const formData = new FormData();
  
    formData.append(
      "purchase",
      JSON.stringify(purchase)
    );
  
    if (bill) {
      if (bill.size > MAX_BILL_SIZE) {
        throw apiError(
          "Supplier bill must not exceed 10 MB.",
          400
        );
      }
  
      formData.append(
        "bill",
        bill,
        bill.name
      );
    }
  
    const result = await request(
      "/purchases",
      {
        method: "POST",
        body: formData,
      }
    );
  
    if (
      result?.success !== true ||
      result?.id == null
    ) {
      throw apiError(
        "The server did not confirm the purchase."
      );
    }
  
    return result;
  }
  
  // =====================================================
  // GET PURCHASE HISTORY
  // =====================================================
  
  export async function getPurchases({
    from = "",
    to = "",
    search = "",
  } = {}) {
    const params = new URLSearchParams();
  
    if (from) params.set("from", from);
  
    if (to) params.set("to", to);
  
    if (search.trim()) {
      params.set("search", search.trim());
    }
  
    const query = params.toString();
  
    const result = await request(
      `/purchases${query ? `?${query}` : ""}`
    );
  
    if (!Array.isArray(result)) {
      throw apiError(
        "Invalid purchase history response."
      );
    }
  
    return result;
  }
  
  // =====================================================
  // GET PURCHASE DETAILS
  // =====================================================
  
  export async function getPurchase(id) {
    return request(
      `/purchases/${encodeURIComponent(id)}`
    );
  }
  
  // =====================================================
  // DOWNLOAD SUPPLIER BILL
  // =====================================================
  
  export async function downloadBill(
    purchaseId,
    fileName
  ) {
    const blob = await request(
      `/purchases/${encodeURIComponent(purchaseId)}/bill`,
      {},
      "blob"
    );
  
    const url = URL.createObjectURL(blob);
  
    const link = document.createElement("a");
  
    link.href = url;
  
    link.download =
      fileName || `supplier-bill-${purchaseId}`;
  
    document.body.appendChild(link);
  
    link.click();
  
    link.remove();
  
    window.setTimeout(
      () => URL.revokeObjectURL(url),
      1000
    );
  }
  
  // =====================================================
  // DAILY EXPENSE REPORT
  // =====================================================
  
  export async function getDailyReport(date) {
    const params = new URLSearchParams();
  
    if (date) params.set("date", date);
  
    const query = params.toString();
  
    return request(
      `/reports/daily${query ? `?${query}` : ""}`
    );
  }
  
  // =====================================================
  // MONTHLY EXPENSE REPORT
  // =====================================================
  
  export async function getMonthlyReport(month) {
    const params = new URLSearchParams();
  
    if (month) params.set("month", month);
  
    const query = params.toString();
  
    return request(
      `/reports/monthly${query ? `?${query}` : ""}`
    );
  }
  
  // =====================================================
  // SRI LANKAN DATE
  // =====================================================
  
  export function todayInSriLanka() {
    const parts = new Intl.DateTimeFormat(
      "en-CA",
      {
        timeZone: "Asia/Colombo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }
    ).formatToParts(new Date());
  
    const values = Object.fromEntries(
      parts.map(
        (part) => [part.type, part.value]
      )
    );
  
    return (
      `${values.year}-` +
      `${values.month}-` +
      `${values.day}`
    );
  }
  
  // =====================================================
  // PRICE FORMAT
  // =====================================================
  
  export function formatMoney(value) {
    if (
      value === null ||
      value === undefined ||
      !Number.isFinite(Number(value))
    ) {
      return "—";
    }
  
    return `Rs. ${Number(value).toLocaleString(
      "en-LK",
      {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    )}`;
  }
  
  // =====================================================
  // RECORDED DATE AND TIME
  // =====================================================
  
  export function formatRecordedAt(value) {
    if (!value) return "—";
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return String(value);
    }
  
    return date.toLocaleString(
      "en-LK",
      {
        timeZone: "Asia/Colombo",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }
    );
  }
  
  // =====================================================
  // DEFAULT EXPORT
  // =====================================================
  
  const rawMaterialApi = {
    createPurchase,
  
    getPurchases,
  
    getPurchase,
  
    downloadBill,
  
    getDailyReport,
  
    getMonthlyReport,
  
    todayInSriLanka,
  
    formatMoney,
  
    formatRecordedAt,
  };
  
  export default rawMaterialApi;