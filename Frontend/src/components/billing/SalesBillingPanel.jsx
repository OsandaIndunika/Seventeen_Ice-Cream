
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Plus,
  Trash2,
  ReceiptText,
  Download,
  Share2,
  RefreshCw,
  CheckCircle2,
  CreditCard,
  Wallet,
  AlertCircle,
} from "lucide-react";

import { jsPDF } from "jspdf";

import { salesBillingApi } from
  "../../services/salesBillingApi";

import { salesVehicleApi } from
  "../../services/salesVehicleApi";

import DirectBankTransferPayment from
  "./DirectBankTransferPayment";

import DirectChequePayment from
  "./DirectChequePayment";

// ==========================================
// PRICE REFRESH CONFIGURATION
// ==========================================

const PRICE_REFRESH_INTERVAL = 10000;

// ==========================================
// STYLES
// ==========================================

const inputClass =
  "w-full rounded-xl border border-slate-200 " +
  "bg-slate-50 px-4 py-3 outline-none " +
  "focus:border-[#3654FF] focus:ring-2 focus:ring-blue-100";

const primaryButtonClass =
  "flex w-full items-center justify-center gap-2 " +
  "rounded-xl bg-[#3654FF] px-5 py-3 " +
  "font-bold text-white hover:bg-[#2942D2] " +
  "disabled:cursor-not-allowed disabled:opacity-50";

// ==========================================
// HELPERS
// ==========================================

function money(value) {
  return (
    "Rs. " +
    Number(value ?? 0).toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function productName(product) {
  return [
    product.flavour,
    product.productName,
    product.size ? `(${product.size})` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function paymentMethodName(method) {
  return (
    {
      CASH: "Cash",
      CREDIT: "Credit",
      BANK_TRANSFER: "Bank Transfer",
      CHEQUE: "Cheque",
    }[method] ||
    method ||
    "Unknown"
  );
}

async function notifySafely(callback, bill) {
  if (typeof callback !== "function") return;

  try {
    await callback(bill);
  } catch (error) {
    console.warn(
      "Dashboard refresh callback failed:",
      error
    );
  }
}

// ==========================================
// NEW: WHOLESALE PRICE HELPERS
//
// Current prices are retrieved through:
//
// salesBillingApi.getProducts()
//
// The backend obtains these prices from:
//
// public.wholesale_price_catalog
//
// Only unsaved bill items are repriced.
//
// Saved invoices are NEVER repriced.
// ==========================================

function normalizeValue(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase();
}

function validWholesalePrice(value) {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    typeof value === "object" ||
    String(value).trim() === ""
  ) {
    return false;
  }

  const amount = Number(value);

  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > 99999999.99
  ) {
    return false;
  }

  const cents = Math.round(amount * 100);

  return (
    Number.isSafeInteger(cents) &&
    Math.abs(amount - cents / 100) < 0.0000001
  );
}

function priceToCents(value) {
  return Math.round(Number(value) * 100);
}

function calculateLineTotal(price, quantity) {
  if (!validWholesalePrice(price)) {
    return null;
  }

  const count = Number(quantity);

  if (
    !Number.isSafeInteger(count) ||
    count <= 0
  ) {
    return null;
  }

  const totalCents =
    priceToCents(price) * count;

  return Number.isSafeInteger(totalCents)
    ? totalCents / 100
    : null;
}

// ==========================================
// VALIDATE CURRENT BILLABLE PRODUCTS
// ==========================================

function validateBillableProducts(result) {
  if (!Array.isArray(result)) {
    throw new Error(
      "Invalid billable products response."
    );
  }

  const stockIds = new Set();

  for (const product of result) {
    if (
      !product ||
      product.stockId == null ||
      !normalizeValue(product.productId) ||
      !normalizeValue(product.flavour)
    ) {
      throw new Error(
        "Invalid lorry product information."
      );
    }

    const stockId =
      String(product.stockId);

    if (stockIds.has(stockId)) {
      throw new Error(
        "Duplicate billable product record. " +
        "Check the wholesale price catalogue."
      );
    }

    stockIds.add(stockId);
  }

  return result;
}

// ==========================================
// FIND CURRENT PRICE FOR UNSAVED BILL ITEM
//
// Match using:
// - Exact lorry stock ID
// - Original product ID
// - Selected flavour
//
// Never use a different flavour's price.
// Never use an outdated price as fallback.
// ==========================================

function findCurrentProduct(item, products) {
  const matches = products.filter(
    (product) =>
      String(product.stockId) ===
        String(item.stockId) &&
      normalizeValue(product.productId) ===
        normalizeValue(item.productId) &&
      normalizeValue(product.flavour) ===
        normalizeValue(item.flavour)
  );

  if (matches.length !== 1) {
    return null;
  }

  const product = matches[0];

  if (!validWholesalePrice(product.unitPrice)) {
    return null;
  }

  return product;
}

// ==========================================
// REFRESH UNSAVED BILL PRICES
//
// The original draft data remains intact.
//
// Production batches, quantities, stock IDs
// and product details are preserved.
// ==========================================

function repriceDraftItems(items, products) {
  return items.map((item) => {
    const currentProduct =
      findCurrentProduct(item, products);

    const currentPrice = currentProduct
      ? Number(currentProduct.unitPrice)
      : null;

    const lineTotal =
      calculateLineTotal(
        currentPrice,
        item.quantity
      );

    return {
      ...item,

      unitPrice: currentPrice,

      lineTotal,

      priceAvailable:
        currentPrice !== null &&
        lineTotal !== null,
    };
  });
}

function calculateDraftTotal(items) {
  let totalCents = 0;

  for (const item of items) {
    const lineTotal = calculateLineTotal(
      item.unitPrice,
      item.quantity
    );

    if (lineTotal === null) {
      return null;
    }

    totalCents += priceToCents(lineTotal);

    if (!Number.isSafeInteger(totalCents)) {
      return null;
    }
  }

  return totalCents / 100;
}

// ==========================================
// DETECT PRICE CHANGES
//
// Compare individual prices, not only
// the overall invoice total.
// ==========================================

function draftPricesChanged(previous, latest) {
  if (previous.length !== latest.length) {
    return true;
  }

  return latest.some((item, index) => {
    const oldItem = previous[index];

    return (
      String(item.vehicleBatchStockId) !==
        String(oldItem.vehicleBatchStockId) ||
      !validWholesalePrice(oldItem.unitPrice) ||
      !validWholesalePrice(item.unitPrice) ||
      priceToCents(item.unitPrice) !==
        priceToCents(oldItem.unitPrice)
    );
  });
}

// ==========================================
// APPLY VERIFIED BACKEND PAYMENT SUMMARY
//
// EXISTING FUNCTIONALITY UNCHANGED
//
// Only confirmed payments are counted.
// ==========================================

function mergeVerifiedPaymentSummary(bill, summary) {
  if (!bill || !summary) {
    throw new Error(
      "Missing invoice or payment verification information."
    );
  }

  if (Number(summary.billId) !== Number(bill.id)) {
    throw new Error(
      "Payment summary does not belong to this invoice."
    );
  }

  const invoiceTotal = Number(
    summary.totalAmount ?? bill.totalAmount
  );

  const confirmedCash = Number(
    summary.confirmedCash ??
    bill.confirmedCash ??
    0
  );

  const reportedNonCash = Number(
    summary.confirmedNonCash ?? 0
  );

  if (
    ![
      invoiceTotal,
      confirmedCash,
      reportedNonCash,
    ].every(Number.isFinite) ||
    invoiceTotal <= 0 ||
    confirmedCash < 0 ||
    reportedNonCash < 0
  ) {
    throw new Error(
      "Invalid payment totals returned by Spring Boot."
    );
  }

  const records = Array.isArray(summary.payments)
    ? summary.payments
    : [];

  const confirmedProofs = records.filter((payment) => {
    const status = String(
      payment.status || ""
    ).toUpperCase();

    const method = String(
      payment.method ??
      payment.paymentMethod ??
      ""
    ).toUpperCase();

    return (
      status === "CONFIRMED" &&
      ["BANK_TRANSFER", "CHEQUE"].includes(method)
    );
  });

  const seenIds = new Set();

  const confirmedFromProofs =
    confirmedProofs.reduce((total, payment) => {
      const id =
        payment.id ?? payment.paymentId;

      if (
        id == null ||
        seenIds.has(String(id))
      ) {
        throw new Error(
          "Duplicate or missing confirmed payment proof ID."
        );
      }

      seenIds.add(String(id));

      const amount = Number(payment.amount);

      if (
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        throw new Error(
          "Invalid confirmed bank or cheque payment amount."
        );
      }

      return total + amount;
    }, 0);

  const confirmedNonCash = Math.max(
    reportedNonCash,
    confirmedFromProofs
  );

  const confirmedPaid =
    confirmedCash + confirmedNonCash;

  if (confirmedPaid > invoiceTotal + 0.01) {
    throw new Error(
      "Confirmed payment exceeds invoice total. Check backend records."
    );
  }

  if (
    confirmedProofs.length > 0 &&
    Math.abs(
      reportedNonCash - confirmedFromProofs
    ) > 0.01
  ) {
    console.warn(
      "Backend aggregate differs from confirmed proofs.",
      {
        billId: bill.id,
        reportedNonCash,
        confirmedFromProofs,
      }
    );
  }

  const remainingBalance = Math.max(
    0,
    invoiceTotal - confirmedPaid
  );

  const isPaid =
    confirmedPaid >= invoiceTotal - 0.005 &&
    remainingBalance <= 0.005;

  return {
    ...bill,
    totalAmount: invoiceTotal,
    confirmedCash,
    confirmedNonCash,
    confirmedPaid,
    remainingBalance,
    paymentStatus: isPaid
      ? "PAID"
      : confirmedPaid > 0
        ? "PARTIALLY_PAID"
        : "PENDING",
  };
}

// ==========================================
// BATCH HELPERS
// ==========================================

const BATCH_INVENTORY_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

function getBillingToken() {
  try {
    const data = JSON.parse(
      sessionStorage.getItem("seventeen_auth") ||
      "null"
    );

    return (
      data?.token ||
      data?.accessToken ||
      data?.jwt ||
      data?.user?.token ||
      null
    );
  } catch {
    return null;
  }
}

function savedBatchNumber(item) {
  return String(
    item?.batchNumber ??
    item?.batch_number ??
    ""
  ).trim();
}

// ==========================================
// EXISTING BATCH AVAILABILITY
//
// No batch approval-status dependency.
// ==========================================

function batchCanBeSold(batch) {
  const available = Number(
    batch?.availableQuantity ??
    batch?.available_quantity ??
    (
      Number(batch?.quantity ?? 0) -
      Number(
        batch?.reservedQuantity ??
        batch?.reserved_quantity ??
        0
      )
    )
  );

  return (
    batch != null &&
    String(
      batch.batchNumber ??
      batch.batch_number ??
      ""
    ).trim() !== "" &&
    Number.isFinite(available) &&
    available > 0
  );
}

// ==========================================
// REQUIRE SAVED BATCH INFORMATION
//
// EXISTING FUNCTIONALITY UNCHANGED
// ==========================================

function requirePersistedBillBatches(bill) {
  if (
    !Array.isArray(bill?.items) ||
    bill.items.length === 0 ||
    bill.items.some(
      (item) => !savedBatchNumber(item)
    )
  ) {
    throw new Error(
      "Saved invoice batch details are missing. " +
      "Update SalesBillingService and getBill to " +
      "persist and return batchNumber for every " +
      "billed line before generating the invoice PDF."
    );
  }
}

// ==========================================
// BUILD SALES INVOICE PDF
//
// ORIGINAL PDF DESIGN COMPLETELY PRESERVED.
//
// Prices come from the saved invoice.
//
// Do not retrieve current catalogue prices
// when generating a previously saved bill.
// ==========================================

function buildInvoicePDF(bill) {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const margin = 15;

  let y = 20;

  const write = (
    value,
    x,
    positionY,
    options = {}
  ) => {
    doc.text(
      String(value ?? ""),
      x,
      positionY,
      options
    );
  };

  const newPageIfNeeded = (
    neededHeight = 12
  ) => {
    if (y + neededHeight > 280) {
      doc.addPage();
      y = 20;
    }
  };

  // ========================================
  // INVOICE HEADER
  // ========================================

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);

  write(
    "SATHUTU SINA DAIRIES",
    margin,
    y
  );

  y += 7;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);

  write(
    "Ice Cream and Dairy Products",
    margin,
    y
  );

  y += 5;

  write("Sri Lanka", margin, y);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);

  write(
    "SALES INVOICE",
    pageWidth - margin,
    21,
    { align: "right" }
  );

  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.8);

  doc.line(margin, 38, 195, 38);

  y = 48;

  // ========================================
  // INVOICE INFORMATION
  // ========================================

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);

  const date = bill.createdAt
    ? new Date(
        bill.createdAt
      ).toLocaleString("en-GB", {
        timeZone: "Asia/Colombo",
      })
    : "";

  write(
    `Invoice No: INV-${bill.id}`,
    margin,
    y
  );

  write(
    `Date: ${date}`,
    pageWidth - margin,
    y,
    { align: "right" }
  );

  y += 8;

  doc.setFont("helvetica", "bold");

  write("BILL TO", margin, y);

  y += 6;

  doc.setFont("helvetica", "normal");

  write(
    bill.customerName || "Customer",
    margin,
    y
  );

  y += 6;

  if (bill.customerPhone) {
    write(
      `Phone: ${bill.customerPhone}`,
      margin,
      y
    );

    y += 6;
  }

  write(
    `Vehicle: ${bill.vehicleNumber || ""}`,
    margin,
    y
  );

  y += 12;

  // ========================================
  // PRODUCT TABLE
  // ========================================

  const drawTableHeader = () => {
    doc.setFillColor(232, 238, 248);

    doc.rect(
      margin,
      y - 6,
      180,
      10,
      "F"
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);

    write("PRODUCT", 18, y);
    write("BATCH", 115, y);
    write("QTY", 137, y);

    write(
      "PRICE",
      159,
      y,
      { align: "right" }
    );

    write(
      "AMOUNT",
      192,
      y,
      { align: "right" }
    );

    y += 9;
  };

  drawTableHeader();

  const items = Array.isArray(bill.items)
    ? bill.items
    : [];

  for (const item of items) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    const description =
      `${item.productName || ""} - ` +
      `${item.flavour || ""}` +
      (
        item.size
          ? ` (${item.size})`
          : ""
      );

    const descriptionLines =
      doc.splitTextToSize(
        description,
        86
      );

    const rowHeight = Math.max(
      9,
      descriptionLines.length * 5 + 4
    );

    if (y + rowHeight > 280) {
      doc.addPage();
      y = 20;

      drawTableHeader();

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
    }

    doc.text(
      descriptionLines,
      18,
      y
    );

    write(
      savedBatchNumber(item),
      115,
      y
    );

    write(
      item.quantity,
      140,
      y,
      { align: "right" }
    );

    write(
      Number(
        item.unitPrice ?? 0
      ).toFixed(2),
      159,
      y,
      { align: "right" }
    );

    write(
      Number(
        item.lineTotal ??
        Number(item.unitPrice ?? 0) *
        Number(item.quantity ?? 0)
      ).toFixed(2),
      192,
      y,
      { align: "right" }
    );

    y += rowHeight;

    doc.setDrawColor(220, 226, 235);

    doc.line(
      16,
      y - 3,
      194,
      y - 3
    );
  }

  y += 9;

  // ========================================
  // INVOICE TOTAL
  // ========================================

  newPageIfNeeded(100);

  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.6);

  doc.line(115, y, 195, y);

  y += 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);

  write("TOTAL", 116, y);

  write(
    money(bill.totalAmount),
    194,
    y,
    { align: "right" }
  );

  y += 12;

  // ========================================
  // LATEST PAYMENT INFORMATION
  // ========================================

  const confirmedCash = Number(
    bill.confirmedCash ?? 0
  );

  const confirmedNonCash = Number(
    bill.confirmedNonCash ?? 0
  );

  const confirmedPaid = Number(
    bill.confirmedPaid ??
    (confirmedCash + confirmedNonCash)
  );

  const remainingBalance = Number(
    bill.remainingBalance ?? 0
  );

  const isPaid =
    String(
      bill.paymentStatus || ""
    ).toUpperCase() === "PAID" &&
    remainingBalance <= 0.005;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);

  write(
    `Payment Method: ${paymentMethodName(
      bill.paymentMethod
    )}`,
    margin,
    y
  );

  y += 7;

  write(
    `Payment Status: ${
      isPaid
        ? "PAID"
        : bill.paymentStatus || "PENDING"
    }`,
    margin,
    y
  );

  y += 7;

  write(
    `Confirmed Cash: ${money(confirmedCash)}`,
    margin,
    y
  );

  y += 7;

  write(
    `Confirmed Bank / Cheque: ${money(
      confirmedNonCash
    )}`,
    margin,
    y
  );

  y += 7;

  write(
    `Total Confirmed Paid: ${money(
      confirmedPaid
    )}`,
    margin,
    y
  );

  y += 7;

  write(
    `Outstanding: ${money(
      remainingBalance
    )}`,
    margin,
    y
  );

  y += 12;

  // ========================================
  // PAYMENT NOTE
  // ========================================

  doc.setFontSize(9);

  doc.setTextColor(100, 116, 139);

  const note = isPaid
    ? (
        "Full payment has been confirmed " +
        "in the company records."
      )
    : (
        "This invoice is not proof of payment. " +
        "Any outstanding balance remains payable."
      );

  doc.text(
    doc.splitTextToSize(note, 175),
    margin,
    y
  );

  y += 20;

  newPageIfNeeded(15);

  // ========================================
  // FOOTER
  // ========================================

  doc.setTextColor(30, 58, 138);
  doc.setFont("helvetica", "bold");

  write(
    "Thank you for choosing Sathutu Sina Dairies!",
    pageWidth / 2,
    y,
    { align: "center" }
  );

  y += 6;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  write(
    "Happiness in Every Scoop!",
    pageWidth / 2,
    y,
    { align: "center" }
  );

  return doc;
}

// ==========================================
// MAIN SALES BILLING PANEL
// ==========================================

export default function SalesBillingPanel({
  onBillCreated,
  onPaymentRecorded,
  onCreditBalanceChanged,
  onViewCreditBalances,
}) {

  // ========================================
  // EXISTING STATES
  // ========================================

  const [products, setProducts] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [customerName, setCustomerName] =
    useState("");

  const [customerPhone, setCustomerPhone] =
    useState("");

  const [selectedStockId, setSelectedStockId] =
    useState("");

  const [batchInventory, setBatchInventory] =
    useState([]);

  const [batchLoading, setBatchLoading] =
    useState(false);

  const [batchError, setBatchError] =
    useState("");

  const [
    selectedBatchStockId,
    setSelectedBatchStockId,
  ] = useState("");

  const [batchRefresh, setBatchRefresh] =
    useState(0);

  const [quantity, setQuantity] =
    useState("1");

  const [items, setItems] =
    useState([]);

  const [paymentMethod, setPaymentMethod] =
    useState("CASH");

  const [createdBill, setCreatedBill] =
    useState(null);

  const [cashAmount, setCashAmount] =
    useState("");

  const [confirmingCash, setConfirmingCash] =
    useState(false);

  const [generatingPDF, setGeneratingPDF] =
    useState(false);

  const [refreshingBill, setRefreshingBill] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  // ========================================
  // NEW: WHOLESALE PRICE STATES
  // ========================================

  const [pricesVerified, setPricesVerified] =
    useState(false);

  const [priceError, setPriceError] =
    useState("");

  const [pricesRefreshing, setPricesRefreshing] =
    useState(false);

  const [priceNotice, setPriceNotice] =
    useState("");

  // ========================================
  // EXISTING IDEMPOTENCY KEYS
  // ========================================

  const billKeyRef = useRef(
    crypto.randomUUID()
  );

  const cashKeyRef = useRef(
    crypto.randomUUID()
  );

  const pdfBusyRef = useRef(false);

  // ========================================
  // NEW: PRICE REQUEST REFERENCES
  // ========================================

  const mountedRef = useRef(false);

  const productRequestRef = useRef(null);

  const savingRef = useRef(false);

  const savedBillRef = useRef(false);

  // Preserve an attempted submission if
  // the server response is uncertain.

  const pendingBillPayloadRef = useRef(null);

  // ========================================
  // LOAD AVAILABLE LORRY PRODUCTS
  //
  // UPDATED:
  //
  // Retrieves current Admin-controlled
  // wholesale prices.
  //
  // Background refresh does not clear
  // customer details, quantities, selected
  // products or production batches.
  //
  // Saved invoices remain untouched.
  // ========================================

  const loadProducts = useCallback(
    ({ background = false } = {}) => {

      if (
        !mountedRef.current ||
        savedBillRef.current
      ) {
        return Promise.resolve(null);
      }

      if (productRequestRef.current) {
        return productRequestRef.current.promise;
      }

      const request = {
        promise: null,
      };

      productRequestRef.current = request;

      if (!background) {
        setLoading(true);
      }

      setPricesRefreshing(true);

      const runRequest = async () => {
        try {
          const result =
            await salesBillingApi.getProducts();

          const validated =
            validateBillableProducts(result);

          if (
            !mountedRef.current ||
            productRequestRef.current !== request ||
            savedBillRef.current
          ) {
            return null;
          }

          setProducts(validated);

          setPricesVerified(true);

          setPriceError("");

          return validated;

        } catch (err) {

          if (
            mountedRef.current &&
            productRequestRef.current === request &&
            !savedBillRef.current
          ) {
            setPricesVerified(false);

            setPriceError(
              err?.message ||
              "Unable to verify current wholesale prices."
            );
          }

          return null;

        } finally {

          if (
            productRequestRef.current === request
          ) {
            productRequestRef.current = null;

            if (mountedRef.current) {
              setLoading(false);

              setPricesRefreshing(false);
            }
          }
        }
      };

      request.promise = runRequest();

      return request.promise;
    },
    []
  );

  // ========================================
  // INITIAL PRICE LOADING
  // ========================================

  useEffect(() => {
    mountedRef.current = true;

    loadProducts();

    return () => {
      mountedRef.current = false;

      productRequestRef.current = null;
    };

  }, [loadProducts]);

  // ========================================
  // NEW: AUTOMATIC WHOLESALE PRICE REFRESH
  //
  // Refresh every 10 seconds while the
  // unsaved bill is open.
  //
  // Refresh when browser receives focus.
  //
  // Refresh when returning to the tab.
  //
  // Stop refreshing after invoice creation.
  // ========================================

  useEffect(() => {

    if (createdBill) {
      return;
    }

    function refreshIfVisible() {
      if (
        document.visibilityState === "visible" &&
        !savingRef.current &&
        !savedBillRef.current &&
        !pendingBillPayloadRef.current
      ) {
        loadProducts({
          background: true,
        });
      }
    }

    const interval = window.setInterval(
      refreshIfVisible,
      PRICE_REFRESH_INTERVAL
    );

    window.addEventListener(
      "focus",
      refreshIfVisible
    );

    document.addEventListener(
      "visibilitychange",
      refreshIfVisible
    );

    return () => {
      window.clearInterval(interval);

      window.removeEventListener(
        "focus",
        refreshIfVisible
      );

      document.removeEventListener(
        "visibilitychange",
        refreshIfVisible
      );
    };

  }, [createdBill, loadProducts]);

  // ========================================
  // LOAD BATCH INVENTORY
  //
  // EXISTING FUNCTIONALITY UNCHANGED
  //
  // No quality-status dependency.
  // ========================================

  useEffect(() => {
    let cancelled = false;

    async function loadBatches() {
      setBatchLoading(true);
      setBatchError("");
      setBatchInventory([]);

      try {
        const session =
          await salesVehicleApi.currentSession();

        const vehicleId = Number(
          session?.vehicleId ??
          session?.vehicle_id
        );

        if (
          !session?.active ||
          !Number.isSafeInteger(vehicleId) ||
          vehicleId <= 0
        ) {
          throw new Error(
            "Select an active sales lorry " +
            "before creating a bill."
          );
        }

        const token =
          getBillingToken();

        if (!token) {
          throw new Error(
            "Login token is missing. " +
            "Please sign in again."
          );
        }

        const response = await fetch(
          `${BATCH_INVENTORY_BASE}/api/sales/vehicles/${vehicleId}/batch-inventory`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
            cache: "no-store",
          }
        );

        if (!response.ok) {
          let msg =
            `Batch inventory failed (${response.status}).`;

          try {
            const detail = await response.json();

            msg =
              detail.message ||
              detail.detail ||
              msg;
          } catch {
            // Keep the HTTP error message.
          }

          throw new Error(msg);
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error(
            "Invalid batch inventory response."
          );
        }

        if (!cancelled) {
          setBatchInventory(data);
        }

      } catch (err) {
        if (!cancelled) {
          setBatchError(
            err?.message ||
            "Unable to retrieve lorry batches."
          );
        }

      } finally {
        if (!cancelled) {
          setBatchLoading(false);
        }
      }
    }

    loadBatches();

    return () => {
      cancelled = true;
    };

  }, [batchRefresh]);

  // ========================================
  // SELECTED PRODUCT
  //
  // Automatically uses latest product data.
  // ========================================

  const selectedProduct = products.find(
    (product) =>
      String(product.stockId) ===
      String(selectedStockId)
  );

  const selectedPriceAvailable =
    pricesVerified &&
    !priceError &&
    validWholesalePrice(
      selectedProduct?.unitPrice
    );

  // ========================================
  // SELECTED PRODUCT'S BATCHES
  // ========================================

  const selectedBatchProduct =
    batchInventory.find(
      (row) =>
        String(row.vehicleStockId) ===
        String(selectedStockId)
    );

  const productBatches = Array.isArray(
    selectedBatchProduct?.batches
  )
    ? selectedBatchProduct.batches
    : [];

  // ========================================
  // EXISTING AVAILABLE BATCHES
  // ========================================

  const availableBatches =
    productBatches.filter(batchCanBeSold);

  const unavailableBatches =
    productBatches.filter(
      (batch) => !batchCanBeSold(batch)
    );

  const selectedBatch =
    availableBatches.find(
      (row) =>
        String(row.vehicleBatchStockId) ===
        String(selectedBatchStockId)
    );

  const selectedBatchAlreadyInBill =
    items
      .filter(
        (row) =>
          String(row.vehicleBatchStockId) ===
          String(selectedBatchStockId)
      )
      .reduce(
        (sum, row) =>
          sum + Number(row.quantity),
        0
      );

  const selectedBatchRemaining =
    selectedBatch
      ? Math.max(
          0,
          Number(
            selectedBatch.availableQuantity
          ) -
          selectedBatchAlreadyInBill
        )
      : 0;

  // ========================================
  // NEW: CURRENT UNSAVED BILL PRICES
  //
  // Recalculate only draft items using the
  // latest wholesale price catalogue.
  //
  // Do NOT apply these prices to createdBill.
  // ========================================

  const pricedItems = useMemo(() => {
    return repriceDraftItems(
      items,
      pricesVerified && !priceError
        ? products
        : []
    );

  }, [
    items,
    products,
    pricesVerified,
    priceError,
  ]);

  const unavailablePriceItems =
    pricedItems.filter(
      (item) => !item.priceAvailable
    );

  const allDraftPricesAvailable =
    pricesVerified &&
    !priceError &&
    unavailablePriceItems.length === 0;

  // ========================================
  // CALCULATE CURRENT BILL TOTAL
  // ========================================

  const grandTotal = useMemo(
    () => {
      if (pricedItems.length === 0) {
        return 0;
      }

      if (!allDraftPricesAvailable) {
        return null;
      }

      return calculateDraftTotal(
        pricedItems
      );
    },
    [
      pricedItems,
      allDraftPricesAvailable,
    ]
  );

  // ========================================
  // DETECT ADMIN PRICE CHANGES
  //
  // Update only the existing unsaved bill.
  //
  // No new invoice columns or PDF changes.
  // ========================================

  useEffect(() => {
    if (
      createdBill ||
      savingRef.current ||
      pendingBillPayloadRef.current ||
      !pricesVerified ||
      priceError ||
      items.length === 0
    ) {
      return;
    }

    const latestItems =
      repriceDraftItems(
        items,
        products
      );

    const hasChanged =
      latestItems.some((item, index) => {
        return (
          item.priceAvailable &&
          validWholesalePrice(
            items[index].unitPrice
          ) &&
          priceToCents(item.unitPrice) !==
            priceToCents(
              items[index].unitPrice
            )
        );
      });

    if (!hasChanged) {
      return;
    }

    setItems((previous) =>
      previous.map((item) => {
        const currentProduct =
          findCurrentProduct(
            item,
            products
          );

        if (!currentProduct) {
          return item;
        }

        return {
          ...item,
          unitPrice: Number(
            currentProduct.unitPrice
          ),
        };
      })
    );

    setPriceNotice(
      "Wholesale prices have been updated by Admin. " +
      "The selected products and grand total now " +
      "use the latest available selling prices."
    );

  }, [
    products,
    items,
    pricesVerified,
    priceError,
    createdBill,
  ]);

  // ========================================
  // CREDIT AND PAYMENT INFORMATION
  //
  // EXISTING SAVED BILL LOGIC UNCHANGED
  // ========================================

  const isCreditBill =
    createdBill?.paymentMethod === "CREDIT";

  const confirmedCash = Number(
    createdBill?.confirmedCash ?? 0
  );

  const confirmedNonCash = Number(
    createdBill?.confirmedNonCash ?? 0
  );

  const remainingBalance = Number(
    createdBill?.remainingBalance ?? 0
  );

  const hasOutstandingCredit =
    isCreditBill && remainingBalance > 0;

  const isCreditPaid =
    isCreditBill && remainingBalance === 0;

  // ========================================
  // ADD PRODUCT TO DRAFT
  //
  // Existing batch and stock validation
  // preserved.
  //
  // New items use current wholesale prices.
  // ========================================

  function addItem(event) {
    event.preventDefault();

    if (
      savingRef.current ||
      pendingBillPayloadRef.current
    ) {
      return;
    }

    setError("");
    setSuccess("");

    if (
      !pricesVerified ||
      priceError ||
      pricesRefreshing ||
      !selectedPriceAvailable
    ) {
      setError(
        "Current wholesale price is unavailable. " +
        "Refresh prices before adding products."
      );

      return;
    }

    const count = Number(quantity);

    if (
      !selectedProduct ||
      !selectedBatch ||
      !Number.isSafeInteger(count) ||
      count <= 0
    ) {
      setError(
        "Select a lorry product, an available " +
        "batch and a valid quantity."
      );

      return;
    }

    // ======================================
    // EXISTING BATCH VALIDATION
    // ======================================

    if (!batchCanBeSold(selectedBatch)) {
      setError(
        "The selected batch has no available stock."
      );

      return;
    }

    if (count > selectedBatchRemaining) {
      setError(
        `Only ${selectedBatchRemaining} units ` +
        `remain available in batch ` +
        `${selectedBatch.batchNumber}.`
      );

      return;
    }

    // ======================================
    // EXISTING AGGREGATE STOCK VALIDATION
    // ======================================

    const aggregateDraft =
      items
        .filter(
          (item) =>
            String(item.stockId) ===
            String(selectedProduct.stockId)
        )
        .reduce(
          (sum, item) =>
            sum + Number(item.quantity),
          0
        );

    if (
      aggregateDraft + count >
      Number(selectedProduct.availableQuantity)
    ) {
      setError(
        "Insufficient aggregate stock on " +
        "the selected lorry."
      );

      return;
    }

    // ======================================
    // ADD OR UPDATE SELECTED BATCH LINE
    //
    // Both existing and new draft lines use
    // current Admin-controlled unit prices.
    // ======================================

    const batchId =
      Number(
        selectedBatch.vehicleBatchStockId
      );

    const currentUnitPrice =
      Number(selectedProduct.unitPrice);

    const existing = items.find(
      (item) =>
        Number(item.vehicleBatchStockId) ===
        batchId
    );

    if (existing) {
      setItems((previous) =>
        previous.map((item) =>
          Number(item.vehicleBatchStockId) ===
          batchId
            ? {
                ...item,

                quantity:
                  Number(item.quantity) + count,

                unitPrice:
                  currentUnitPrice,
              }
            : item
        )
      );

    } else {
      setItems((previous) => [
        ...previous,
        {
          stockId:
            selectedProduct.stockId,

          productId:
            selectedProduct.productId,

          productName:
            selectedProduct.productName,

          size:
            selectedProduct.size,

          flavour:
            selectedProduct.flavour,

          vehicleBatchStockId:
            batchId,

          batchNumber:
            String(selectedBatch.batchNumber),

          quantity:
            count,

          unitPrice:
            currentUnitPrice,
        },
      ]);
    }

    setQuantity("1");
  }

  // ========================================
  // CREATE AND SAVE BILL
  //
  // UPDATED:
  //
  // 1. Retrieve current wholesale prices.
  // 2. Verify every selected product price.
  // 3. Recalculate the unsaved bill.
  // 4. If prices changed, show new total.
  // 5. Save using the existing API payload.
  //
  // Backend still controls the final price
  // and performs atomic stock deductions.
  //
  // Saved invoice and PDF structure remain
  // exactly the same.
  // ========================================

  async function createBill() {
    if (savingRef.current || saving) {
      return;
    }

    const retryPayload =
      pendingBillPayloadRef.current;

    if (
      !retryPayload &&
      (
        !customerName.trim() ||
        items.length === 0
      )
    ) {
      setError(
        "Enter the customer name and add products."
      );

      return;
    }

    if (
      !retryPayload &&
      (
        loading ||
        pricesRefreshing ||
        !allDraftPricesAvailable ||
        grandTotal === null
      )
    ) {
      setError(
        "Current wholesale prices must be " +
        "verified before creating a bill."
      );

      return;
    }

    savingRef.current = true;

    setSaving(true);
    setError("");
    setSuccess("");

    let bill;

    try {

      let payload = retryPayload;

      // ====================================
      // VERIFY PRICES BEFORE A NEW BILL
      //
      // Retrying an uncertain request must
      // reuse its original receipt key and
      // original request payload.
      // ====================================

      if (!payload) {

        const displayedItems =
          pricedItems.map((item) => ({
            ...item,
          }));

        const latestProducts =
          await loadProducts({
            background: true,
          });

        if (
          !mountedRef.current ||
          savedBillRef.current
        ) {
          return;
        }

        if (!latestProducts) {
          throw new Error(
            "Unable to verify the latest wholesale " +
            "prices. Refresh prices and try again."
          );
        }

        const latestItems =
          repriceDraftItems(
            items,
            latestProducts
          );

        if (
          latestItems.some(
            (item) => !item.priceAvailable
          )
        ) {
          throw new Error(
            "One or more selected products no longer " +
            "have an available wholesale price."
          );
        }

        const latestTotal =
          calculateDraftTotal(
            latestItems
          );

        if (latestTotal === null) {
          throw new Error(
            "Invalid invoice total."
          );
        }

        // ==================================
        // PRICE CHANGED DURING VERIFICATION
        //
        // Update the existing draft and allow
        // the Sales Manager to review it.
        //
        // No stock deduction occurs here.
        // ==================================

        if (
          draftPricesChanged(
            displayedItems,
            latestItems
          )
        ) {

          setItems((previous) =>
            previous.map((item) => {
              const currentProduct =
                findCurrentProduct(
                  item,
                  latestProducts
                );

              return currentProduct
                ? {
                    ...item,
                    unitPrice: Number(
                      currentProduct.unitPrice
                    ),
                  }
                : item;
            })
          );

          setPriceNotice(
            "Admin has updated the wholesale prices. " +
            `The new grand total is ${money(latestTotal)}. ` +
            "Review the updated amount and select " +
            "Create and Save Bill again."
          );

          return;
        }

        // ==================================
        // EXISTING BACKEND REQUEST PAYLOAD
        //
        // No unitPrice or total is submitted.
        //
        // Spring Boot reads the actual current
        // wholesale prices from PostgreSQL.
        // ==================================

        payload = {
          receiptKey:
            billKeyRef.current,

          customerName:
            customerName.trim(),

          customerPhone:
            customerPhone.trim(),

          paymentMethod,

          items: latestItems.map((item) => ({
            productId:
              item.productId,

            flavour:
              item.flavour,

            quantity:
              item.quantity,

            vehicleBatchStockId:
              item.vehicleBatchStockId,
          })),
        };

        pendingBillPayloadRef.current =
          payload;
      }

      // ====================================
      // EXISTING BILL CREATION API
      // ====================================

      bill =
        await salesBillingApi.createBill(
          payload
        );

      if (!bill || bill.id == null) {
        throw new Error(
          "The server did not return a saved invoice ID. " +
          "Check existing invoices before retrying."
        );
      }

      // ====================================
      // BILL SUCCESSFULLY SAVED
      //
      // From this point, current wholesale
      // catalogue prices cannot change it.
      // ====================================

      savedBillRef.current = true;

      pendingBillPayloadRef.current = null;

      setCreatedBill(bill);

      setPriceNotice("");
      setPriceError("");

      if (
        !Array.isArray(bill?.items) ||
        bill.items.some(
          (row) => !savedBatchNumber(row)
        )
      ) {
        console.warn(
          "Saved bill response lacks batch-number snapshots. " +
          "Check SalesBillingService."
        );
      }

      billKeyRef.current =
        crypto.randomUUID();

      setSuccess(
        `Invoice INV-${bill.id} created successfully.` +
        (
          bill.paymentMethod === "CREDIT" &&
          Number(bill.remainingBalance) > 0
            ? (
                " The unpaid balance is " +
                "recorded as credit."
              )
            : ""
        )
      );

    } catch (err) {

      const status = Number(
        err?.status ??
        err?.response?.status
      );

      // A confirmed validation or authorization
      // rejection allows the draft to be edited.
      //
      // Network failures and uncertain server
      // errors retain the original receipt key
      // and payload to avoid duplicate sales.

      if (
        [400, 401, 403, 404, 409, 422].includes(
          status
        )
      ) {
        pendingBillPayloadRef.current = null;
      }

      setError(
        (
          err?.message ||
          "Unable to save the bill."
        ) +
        (
          pendingBillPayloadRef.current
            ? (
                " The submission result is uncertain. " +
                "Check existing invoices and retry " +
                "the same request without changing it."
              )
            : ""
        )
      );

      return;

    } finally {

      savingRef.current = false;

      setSaving(false);
    }

    // ======================================
    // EXISTING DASHBOARD CALLBACKS
    // ======================================

    await notifySafely(
      onBillCreated,
      bill
    );

    if (
      bill.paymentMethod === "CREDIT"
    ) {
      await notifySafely(
        onCreditBalanceChanged,
        bill
      );
    }
  }

  // ========================================
  // RECORD ACTUAL CASH
  //
  // EXISTING FUNCTIONALITY UNCHANGED
  // ========================================

  async function receiveCash() {
    if (
      confirmingCash ||
      !createdBill ||
      !["CASH", "CREDIT"].includes(
        createdBill.paymentMethod
      )
    ) {
      return;
    }

    const amount = Number(cashAmount);

    const validPrecision =
      /^\d+(\.\d{1,2})?$/.test(
        cashAmount.trim()
      );

    if (
      !validPrecision ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount >
        Number(createdBill.remainingBalance)
    ) {
      setError(
        "Enter a valid cash amount within " +
        "the remaining balance."
      );

      return;
    }

    if (
      !window.confirm(
        `Confirm physical cash receipt of ` +
        `${money(amount)}?`
      )
    ) {
      return;
    }

    setConfirmingCash(true);
    setError("");
    setSuccess("");

    let updated;

    try {
      updated =
        await salesBillingApi.receiveCash(
          createdBill.id,
          amount.toFixed(2),
          cashKeyRef.current
        );

    } catch (err) {
      setError(
        err.message ||
        "Unable to confirm cash receipt."
      );

      setConfirmingCash(false);

      return;
    }

    setCreatedBill(updated);
    setCashAmount("");

    cashKeyRef.current =
      crypto.randomUUID();

    setSuccess(
      "Cash payment confirmed successfully." +
      (
        updated.paymentMethod === "CREDIT"
          ? (
              Number(updated.remainingBalance) > 0
                ? (
                    " Remaining credit: " +
                    money(updated.remainingBalance)
                  )
                : " The credit bill is fully paid."
            )
          : ""
      )
    );

    setConfirmingCash(false);

    await notifySafely(
      onPaymentRecorded,
      updated
    );

    if (
      updated.paymentMethod === "CREDIT"
    ) {
      await notifySafely(
        onCreditBalanceChanged,
        updated
      );
    }
  }

  // ========================================
  // GET LATEST SAVED INVOICE
  //
  // EXISTING FUNCTIONALITY UNCHANGED
  //
  // Retrieves stored invoice prices.
  // Does NOT retrieve new catalogue prices.
  // ========================================

  const getLatestInvoice = useCallback(
    async (billId) => {
      if (
        !Number.isSafeInteger(Number(billId)) ||
        Number(billId) <= 0
      ) {
        throw new Error(
          "Invalid sales invoice ID."
        );
      }

      const updated =
        await salesBillingApi.getBill(billId);

      if (
        !updated ||
        Number(updated.id) !== Number(billId)
      ) {
        throw new Error(
          "Unable to retrieve the correct invoice."
        );
      }

      let latestBill = updated;

      if (
        ["BANK_TRANSFER", "CHEQUE"].includes(
          updated.paymentMethod
        )
      ) {
        const summary =
          await salesBillingApi.getBillPayments(
            billId
          );

        latestBill =
          mergeVerifiedPaymentSummary(
            updated,
            summary
          );
      }

      setCreatedBill((previous) => {
        if (
          !previous ||
          Number(previous.id) !== Number(billId)
        ) {
          return previous;
        }

        return latestBill;
      });

      return latestBill;
    },
    []
  );

  // ========================================
  // REFRESH CURRENT SAVED BILL
  //
  // EXISTING FUNCTIONALITY UNCHANGED
  // ========================================

  const refreshSavedBill = useCallback(
    async () => {
      const id = createdBill?.id;

      if (!id) return null;

      try {
        return await getLatestInvoice(id);

      } catch (err) {
        console.warn(
          "Unable to refresh saved invoice:",
          err
        );

        return null;
      }
    },
    [
      createdBill?.id,
      getLatestInvoice,
    ]
  );

  // ========================================
  // MANUAL INVOICE REFRESH
  // ========================================

  async function refreshInvoiceStatus() {
    if (
      !createdBill?.id ||
      refreshingBill
    ) {
      return;
    }

    setRefreshingBill(true);
    setError("");

    try {
      const updated =
        await getLatestInvoice(
          createdBill.id
        );

      setSuccess(
        `Invoice INV-${updated.id} refreshed. ` +
        `Current status: ${updated.paymentStatus}.`
      );

    } catch (err) {
      setError(
        err.message ||
        "Unable to refresh invoice status."
      );

    } finally {
      setRefreshingBill(false);
    }
  }

  // ========================================
  // PAYMENT EVIDENCE CALLBACK
  // ========================================

  const handlePaymentEvidenceSubmitted =
    useCallback(
      async () => {
        await refreshSavedBill();
      },
      [refreshSavedBill]
    );

  // ========================================
  // INVOICE PDF FILENAME
  // ========================================

  function invoicePDFName(bill) {
    const stamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-");

    return (
      `Invoice-${bill.id}-` +
      `${String(
        bill.paymentStatus || "PENDING"
      ).toUpperCase()}-${stamp}.pdf`
    );
  }

  // ========================================
  // DOWNLOAD LATEST INVOICE PDF
  //
  // EXISTING FUNCTIONALITY UNCHANGED
  // ========================================

  async function downloadPDF() {
    if (
      !createdBill ||
      pdfBusyRef.current
    ) {
      return;
    }

    pdfBusyRef.current = true;

    setGeneratingPDF(true);
    setError("");

    try {
      const latestBill =
        await getLatestInvoice(
          createdBill.id
        );

      requirePersistedBillBatches(
        latestBill
      );

      const doc =
        buildInvoicePDF(latestBill);

      doc.save(
        invoicePDFName(latestBill)
      );

      setSuccess(
        "Latest invoice PDF downloaded successfully."
      );

    } catch (err) {
      setError(
        err.message ||
        "Unable to download the latest invoice."
      );

    } finally {
      pdfBusyRef.current = false;
      setGeneratingPDF(false);
    }
  }

  // ========================================
  // SHARE LATEST INVOICE PDF
  //
  // EXISTING FUNCTIONALITY UNCHANGED
  // ========================================

  async function sharePDF() {
    if (
      !createdBill ||
      pdfBusyRef.current
    ) {
      return;
    }

    pdfBusyRef.current = true;

    setGeneratingPDF(true);
    setError("");

    try {
      const latestBill =
        await getLatestInvoice(
          createdBill.id
        );

      requirePersistedBillBatches(
        latestBill
      );

      const doc =
        buildInvoicePDF(latestBill);

      const blob =
        doc.output("blob");

      const file = new File(
        [blob],
        invoicePDFName(latestBill),
        {
          type: "application/pdf",
        }
      );

      const shareData = {
        title:
          `Invoice INV-${latestBill.id}`,

        text:
          "Your invoice from Sathutu Sina Dairies.",

        files: [file],
      };

      if (
        navigator.canShare?.(shareData) &&
        navigator.share
      ) {
        await navigator.share(
          shareData
        );

      } else {
        doc.save(
          invoicePDFName(latestBill)
        );

        setSuccess(
          "Latest invoice downloaded. " +
          "Attach it to a WhatsApp message " +
          "or email to the customer."
        );
      }

    } catch (err) {
      if (err.name !== "AbortError") {
        setError(
          err.message ||
          "Unable to share the latest invoice."
        );
      }

    } finally {
      pdfBusyRef.current = false;
      setGeneratingPDF(false);
    }
  }

  // ========================================
  // CREATE ANOTHER BILL
  //
  // Existing functionality preserved.
  //
  // Load latest wholesale prices for the
  // next customer invoice.
  // ========================================

  function startNewBill() {

    savedBillRef.current = false;

    pendingBillPayloadRef.current = null;

    setCreatedBill(null);

    setCustomerName("");
    setCustomerPhone("");

    setSelectedStockId("");
    setSelectedBatchStockId("");

    setQuantity("1");
    setItems([]);

    setPaymentMethod("CASH");
    setCashAmount("");

    setError("");
    setSuccess("");

    setPriceNotice("");
    setPriceError("");

    setProducts([]);
    setPricesVerified(false);

    billKeyRef.current =
      crypto.randomUUID();

    cashKeyRef.current =
      crypto.randomUUID();

    loadProducts();

    setBatchRefresh(
      (value) => value + 1
    );
  }

  // ========================================
  // DRAFT CONTROL STATE
  //
  // Prevent draft changes while verifying
  // prices or saving an invoice.
  // ========================================

  const hasPendingSubmission =
    Boolean(pendingBillPayloadRef.current);

  const draftLocked =
    saving || hasPendingSubmission;

  // ========================================
  // MAIN RENDER
  // ========================================

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm sm:p-7">

      {/* HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-3">

        <h2 className="font-serif text-xl font-bold text-[#17265B]">
          {createdBill
            ? `Invoice INV-${createdBill.id}`
            : "Create New Bill"}
        </h2>

        {!createdBill && (
          <button
            type="button"
            onClick={() => {
              if (draftLocked) return;

              setPriceNotice("");

              loadProducts();

              setBatchRefresh(
                (value) => value + 1
              );
            }}
            disabled={
              loading ||
              pricesRefreshing ||
              draftLocked
            }
            className="flex items-center gap-2 text-sm font-bold text-[#3654FF] disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={
                pricesRefreshing
                  ? "animate-spin"
                  : ""
              }
            />

            {pricesRefreshing
              ? "Refreshing Prices..."
              : "Refresh Prices"}
          </button>
        )}

        {createdBill && (
          <button
            type="button"
            onClick={refreshInvoiceStatus}
            disabled={
              refreshingBill ||
              generatingPDF
            }
            className="flex items-center gap-2 rounded-xl border border-blue-200 px-4 py-2 text-sm font-bold text-[#3654FF] disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={
                refreshingBill
                  ? "animate-spin"
                  : ""
              }
            />

            {refreshingBill
              ? "Refreshing..."
              : "Refresh Invoice"}
          </button>
        )}

      </div>

      {/* ERROR */}

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      {/* SUCCESS */}

      {success && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-green-50 p-4 text-sm text-green-700"
        >
          {success}
        </p>
      )}

      {/* ================================== */}
      {/* CREATE BILL */}
      {/* ================================== */}

      {!createdBill ? (
        <>

          {/* EXISTING PRICE INFORMATION */}

          <div className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-700">
            Product prices are loaded from the
            Admin-controlled wholesale catalog
            and cannot be edited here.
          </div>

          {/* NEW: PRICE REFRESH ERROR */}

          {priceError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-700"
            >
              <AlertCircle
                size={19}
                className="shrink-0"
              />

              <div>
                <p className="font-semibold">
                  Unable to verify wholesale prices
                </p>

                <p className="mt-1">
                  {priceError}
                </p>

                <p className="mt-1 text-xs">
                  Refresh prices before creating
                  a new bill.
                </p>
              </div>
            </div>
          )}

          {/* NEW: ADMIN PRICE UPDATE MESSAGE */}

          {priceNotice && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-800"
            >
              <RefreshCw
                size={18}
                className="shrink-0"
              />

              {priceNotice}
            </div>
          )}

          {/* CUSTOMER INFORMATION */}

          <div className="mt-6 grid gap-4 sm:grid-cols-2">

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Shop / Customer Name
              </label>

              <input
                value={customerName}
                onChange={(event) =>
                  setCustomerName(
                    event.target.value
                  )
                }
                disabled={draftLocked}
                className={inputClass}
                placeholder="Enter customer name"
                maxLength={200}
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Customer Phone
              </label>

              <input
                value={customerPhone}
                onChange={(event) =>
                  setCustomerPhone(
                    event.target.value
                  )
                }
                disabled={draftLocked}
                className={inputClass}
                placeholder="07XXXXXXXX"
                maxLength={30}
              />
            </div>

          </div>

          {/* ================================== */}
          {/* PRODUCT SELECTION */}
          {/* ================================== */}

          <form
            onSubmit={addItem}
            className="mt-6 space-y-4"
          >

            {/* PRODUCT */}

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Product From Selected Lorry
              </label>

              <select
                value={
                  selectedProduct
                    ? selectedStockId
                    : ""
                }
                onChange={(event) => {
                  setSelectedStockId(
                    event.target.value
                  );

                  setSelectedBatchStockId("");
                }}
                className={inputClass}
                disabled={
                  loading ||
                  draftLocked
                }
              >
                <option value="">
                  {loading
                    ? "Loading products..."
                    : "Select a product"}
                </option>

                {products.map((product) => (
                  <option
                    key={product.stockId}
                    value={product.stockId}
                    disabled={
                      !pricesVerified ||
                      Boolean(priceError) ||
                      !validWholesalePrice(
                        product.unitPrice
                      )
                    }
                  >
                    {productName(product)}
                    {" — "}

                    {pricesVerified &&
                    !priceError &&
                    validWholesalePrice(
                      product.unitPrice
                    )
                      ? money(product.unitPrice)
                      : "Price unavailable"}

                    {" — "}
                    {product.availableQuantity} available
                  </option>
                ))}
              </select>
            </div>

            {/* ================================== */}
            {/* EXISTING PRODUCTION BATCH SELECTION */}
            {/* ================================== */}

            <div>
              <label className="mb-2 block text-sm font-semibold">
                Production Batch Number
              </label>

              <select
                value={
                  selectedBatch
                    ? selectedBatchStockId
                    : ""
                }
                onChange={(event) =>
                  setSelectedBatchStockId(
                    event.target.value
                  )
                }
                className={inputClass}
                disabled={
                  !selectedProduct ||
                  batchLoading ||
                  Boolean(batchError) ||
                  draftLocked
                }
                required
              >
                <option value="">
                  {batchLoading
                    ? "Loading lorry batches..."
                    : "Select an available batch"}
                </option>

                {availableBatches.map((batch) => {
                  const draftedQuantity =
                    items
                      .filter(
                        (item) =>
                          String(
                            item.vehicleBatchStockId
                          ) ===
                          String(
                            batch.vehicleBatchStockId
                          )
                      )
                      .reduce(
                        (sum, item) =>
                          sum + Number(item.quantity),
                        0
                      );

                  const remaining = Math.max(
                    0,
                    Number(
                      batch.availableQuantity
                    ) - draftedQuantity
                  );

                  return (
                    <option
                      key={
                        batch.vehicleBatchStockId
                      }
                      value={
                        batch.vehicleBatchStockId
                      }
                      disabled={remaining <= 0}
                    >
                      Batch {batch.batchNumber}
                      {" — "}
                      {remaining} available
                    </option>
                  );
                })}

                {/* ZERO-STOCK BATCHES */}

                {unavailableBatches.map((batch) => (
                  <option
                    key={
                      batch.vehicleBatchStockId
                    }
                    value={
                      batch.vehicleBatchStockId
                    }
                    disabled
                  >
                    Batch {batch.batchNumber}
                    {" — "}
                    No available stock
                  </option>
                ))}

              </select>

              {/* NO AVAILABLE BATCHES */}

              {selectedProduct &&
                !batchLoading &&
                !batchError &&
                availableBatches.length === 0 && (
                  <p className="mt-2 text-sm text-amber-700">
                    No batches with available stock
                    were found for this product.
                    Check the selected lorry inventory.
                  </p>
                )}

              {/* BATCH LOADING ERROR */}

              {batchError && (
                <p
                  role="alert"
                  className="mt-2 text-sm text-red-700"
                >
                  {batchError}
                </p>
              )}

              {/* SELECTED BATCH INFORMATION */}

              {selectedBatch && (
                <p className="mt-2 text-xs text-slate-500">
                  Batch {selectedBatch.batchNumber}:
                  {" "}
                  {selectedBatchRemaining}
                  {" "}
                  units available to add.
                </p>
              )}

            </div>

            {/* ================================== */}
            {/* PRICE, QUANTITY, LINE TOTAL */}
            {/* ================================== */}

            <div className="grid gap-4 sm:grid-cols-3">

              <div>
                <label className="mb-2 block text-sm font-semibold">
                  Unit Price
                </label>

                <input
                  readOnly
                  value={
                    selectedProduct
                      ? (
                          selectedPriceAvailable
                            ? money(
                                selectedProduct.unitPrice
                              )
                            : "Price unavailable"
                        )
                      : ""
                  }
                  placeholder="Automatically filled"
                  className={
                    inputClass +
                    " cursor-not-allowed bg-slate-100"
                  }
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold">
                  Quantity
                </label>

                <input
                  type="number"
                  min="1"
                  max={
                    selectedBatch
                      ? selectedBatchRemaining
                      : undefined
                  }
                  step="1"
                  value={quantity}
                  onChange={(event) =>
                    setQuantity(
                      event.target.value
                    )
                  }
                  disabled={draftLocked}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold">
                  Line Total
                </label>

                <input
                  readOnly
                  value={
                    selectedProduct
                      ? (
                          selectedPriceAvailable &&
                          calculateLineTotal(
                            selectedProduct.unitPrice,
                            quantity
                          ) !== null
                            ? money(
                                calculateLineTotal(
                                  selectedProduct.unitPrice,
                                  quantity
                                )
                              )
                            : "Unavailable"
                        )
                      : ""
                  }
                  className={
                    inputClass +
                    " cursor-not-allowed bg-slate-100"
                  }
                />
              </div>

            </div>

            {/* ADD ITEM */}

            <button
              type="submit"
              disabled={
                !selectedProduct ||
                !selectedBatch ||
                selectedBatchRemaining <= 0 ||
                batchLoading ||
                Boolean(batchError) ||
                loading ||
                pricesRefreshing ||
                !selectedPriceAvailable ||
                draftLocked
              }
              className={primaryButtonClass}
            >
              <Plus size={18} />
              Add Product to Bill
            </button>

          </form>

          {/* ================================== */}
          {/* SELECTED PRODUCTS */}
          {/* ================================== */}

          <h3 className="mb-4 mt-8 font-bold text-[#17265B]">
            Selected Products
          </h3>

          <div className="overflow-x-auto rounded-xl border border-slate-200">

            <table className="w-full min-w-[520px] text-left text-sm">

              <thead className="bg-slate-100">
                <tr>
                  <th className="p-3">
                    Product
                  </th>

                  <th className="p-3">
                    Batch No.
                  </th>

                  <th className="p-3 text-right">
                    Qty
                  </th>

                  <th className="p-3 text-right">
                    Price
                  </th>

                  <th className="p-3 text-right">
                    Total
                  </th>

                  <th className="p-3"></th>
                </tr>
              </thead>

              <tbody>

                {/* CURRENT WHOLESALE PRICES */}

                {pricedItems.map((item) => (
                  <tr
                    key={
                      item.vehicleBatchStockId
                    }
                    className="border-t"
                  >
                    <td className="p-3">
                      {productName(item)}
                    </td>

                    <td className="p-3">
                      {item.batchNumber}
                    </td>

                    <td className="p-3 text-right">
                      {item.quantity}
                    </td>

                    <td className="p-3 text-right">
                      {item.priceAvailable
                        ? money(item.unitPrice)
                        : (
                            <span className="text-xs text-red-600">
                              Unavailable
                            </span>
                          )}
                    </td>

                    <td className="p-3 text-right">
                      {item.priceAvailable
                        ? money(item.lineTotal)
                        : (
                            <span className="text-xs text-red-600">
                              Unavailable
                            </span>
                          )}
                    </td>

                    <td className="p-3 text-right">
                      <button
                        type="button"
                        disabled={draftLocked}
                        onClick={() => {
                          if (
                            savingRef.current ||
                            pendingBillPayloadRef.current
                          ) {
                            return;
                          }

                          setItems(
                            (previous) =>
                              previous.filter(
                                (row) =>
                                  row.vehicleBatchStockId !==
                                  item.vehicleBatchStockId
                              )
                          );
                        }}
                        className="text-red-500 disabled:opacity-50"
                        aria-label="Remove product"
                      >
                        <Trash2 size={17} />
                      </button>
                    </td>
                  </tr>
                ))}

                {items.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-5 text-center text-slate-500"
                    >
                      No products added yet.
                    </td>
                  </tr>
                )}

              </tbody>

            </table>

          </div>

          {/* MISSING CURRENT PRICES */}

          {!loading &&
            pricesVerified &&
            unavailablePriceItems.length > 0 && (
              <p className="mt-3 text-sm text-red-600">
                Some selected products no longer have
                available prices or lorry stock records.
                Refresh prices or remove those items
                before creating a bill.
              </p>
            )}

          {/* GRAND TOTAL */}

          <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 p-5">

            <span className="font-bold">
              Grand Total
            </span>

            <span className="text-2xl font-bold text-[#3654FF]">
              {grandTotal === null
                ? "Unavailable"
                : money(grandTotal)}
            </span>

          </div>

          {/* ================================== */}
          {/* EXISTING PAYMENT METHOD */}
          {/* ================================== */}

          <h3 className="mb-4 mt-7 font-bold text-[#17265B]">
            Payment Method
          </h3>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">

            {[
              ["CASH", "Cash"],
              ["CREDIT", "Credit"],
              ["BANK_TRANSFER", "Bank Transfer"],
              ["CHEQUE", "Cheque"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                disabled={draftLocked}
                onClick={() =>
                  setPaymentMethod(value)
                }
                className={
                  "rounded-xl border-2 px-3 py-3 text-sm font-bold " +
                  (
                    paymentMethod === value
                      ? (
                          "border-[#3654FF] bg-[#EEF1FF] " +
                          "text-[#3654FF]"
                        )
                      : "border-slate-200 text-slate-600"
                  )
                }
              >
                {label}
              </button>
            ))}

          </div>

          {/* ================================== */}
          {/* EXISTING CREDIT INFORMATION */}
          {/* ================================== */}

          {paymentMethod === "CREDIT" && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">

              <div className="flex items-center gap-2 font-bold text-amber-900">
                <CreditCard size={18} />
                Credit Sale
              </div>

              <p className="mt-2 text-sm text-amber-800">
                The invoice will be saved even if
                the customer pays only part of
                the amount. Any unpaid balance
                remains recorded against this
                sales invoice until collected.
              </p>

              <p className="mt-2 text-xs text-amber-700">
                After saving, enter the cash
                actually received. The remaining
                balance can be collected later
                through Sales Billing Credit.
              </p>

            </div>
          )}

          {/* ================================== */}
          {/* EXISTING BANK TRANSFER INFORMATION */}
          {/* ================================== */}

          {paymentMethod === "BANK_TRANSFER" && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">

              The shop owner must transfer the
              <strong> entire invoice amount.</strong>
              {" "}

              After saving, the company's verified
              bank details will appear.
              {" "}

              Upload the transfer slip for Admin
              verification. Partial transfers
              are not accepted.

            </div>
          )}

          {/* ================================== */}
          {/* EXISTING CHEQUE INFORMATION */}
          {/* ================================== */}

          {paymentMethod === "CHEQUE" && (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">

              The shop owner must issue a cheque
              for the
              <strong> entire invoice amount.</strong>
              {" "}

              Collect the original physical cheque
              and upload its photograph for Admin
              verification. Payment is confirmed
              only after bank clearance.

            </div>
          )}

          {/* ================================== */}
          {/* CREATE BILL */}
          {/* ================================== */}

          <button
            type="button"
            onClick={createBill}
            disabled={
              saving ||
              (
                !hasPendingSubmission &&
                (
                  loading ||
                  pricesRefreshing ||
                  !items.length ||
                  !customerName.trim() ||
                  !allDraftPricesAvailable ||
                  grandTotal === null
                )
              )
            }
            className={
              primaryButtonClass +
              " mt-7 py-4"
            }
          >
            <ReceiptText size={18} />

            {saving
              ? "Creating Bill..."
              : hasPendingSubmission
                ? "Retry Bill Submission"
                : "Create and Save Bill"}
          </button>

          <p className="mt-3 text-xs text-slate-500">
            Saving the bill deducts the sold
            products from the selected lorry.
            Selecting a payment method does not
            automatically confirm payment.
          </p>

        </>
      ) : (
        <>

          {/* ================================== */}
          {/* SAVED BILL DETAILS */}
          {/* ORIGINAL DESIGN UNCHANGED */}
          {/* ================================== */}

          <div className="mt-6 rounded-xl border border-green-200 bg-green-50 p-5">

            <div className="flex items-center gap-3">

              <CheckCircle2 className="text-green-600" />

              <div>
                <p className="font-bold text-green-800">
                  Bill Saved
                </p>

                <p className="text-sm text-green-700">
                  Invoice INV-{createdBill.id}
                </p>
              </div>

            </div>

            <div className="mt-5 space-y-3 text-sm">

              <div className="flex flex-wrap justify-between gap-3">
                <span>Customer</span>

                <strong>
                  {createdBill.customerName}
                </strong>
              </div>

              <div className="flex flex-wrap justify-between gap-3">
                <span>Payment Method</span>

                <strong>
                  {paymentMethodName(
                    createdBill.paymentMethod
                  )}
                </strong>
              </div>

              <div className="flex flex-wrap justify-between gap-3">
                <span>Payment Status</span>

                <strong
                  className={
                    createdBill.paymentStatus === "PAID"
                      ? "text-green-700"
                      : "text-amber-700"
                  }
                >
                  {createdBill.paymentStatus}
                </strong>
              </div>

              <div className="flex flex-wrap justify-between gap-3 border-t pt-3">
                <span>Invoice Total</span>

                <strong>
                  {money(createdBill.totalAmount)}
                </strong>
              </div>

              <div className="flex flex-wrap justify-between gap-3">
                <span>Confirmed Cash</span>

                <strong className="text-green-700">
                  {money(confirmedCash)}
                </strong>
              </div>

              {createdBill.confirmedNonCash != null && (
                <div className="flex flex-wrap justify-between gap-3">
                  <span>
                    Confirmed Bank / Cheque
                  </span>

                  <strong className="text-green-700">
                    {money(confirmedNonCash)}
                  </strong>
                </div>
              )}

              {createdBill.confirmedPaid != null && (
                <div className="flex flex-wrap justify-between gap-3">
                  <span>Total Confirmed Paid</span>

                  <strong className="text-green-700">
                    {money(
                      createdBill.confirmedPaid
                    )}
                  </strong>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-3">
                <span>Remaining Balance</span>

                <strong className="text-rose-600">
                  {money(remainingBalance)}
                </strong>
              </div>

            </div>

          </div>

          {/* ================================== */}
          {/* SAVED INVOICE BATCH DETAILS */}
          {/*
            ORIGINAL INVOICE DESIGN PRESERVED.

            Use only prices saved in createdBill.

            Never use pricedItems or current
            wholesale catalogue prices here.
          */}
          {/* ================================== */}

          <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">

            <table className="w-full min-w-[620px] text-left text-sm">

              <thead className="bg-slate-100">
                <tr>
                  <th className="p-3">
                    Product
                  </th>

                  <th className="p-3">
                    Batch No.
                  </th>

                  <th className="p-3 text-right">
                    Qty
                  </th>

                  <th className="p-3 text-right">
                    Price
                  </th>

                  <th className="p-3 text-right">
                    Total
                  </th>
                </tr>
              </thead>

              <tbody>

                {(
                  Array.isArray(createdBill.items)
                    ? createdBill.items
                    : []
                ).map((line, index) => (
                  <tr
                    key={
                      line.itemId ??
                      line.id ??
                      index
                    }
                    className="border-t"
                  >
                    <td className="p-3">
                      {productName(line)}
                    </td>

                    <td className="p-3">
                      {savedBatchNumber(line) ||
                        "Not returned by backend"}
                    </td>

                    <td className="p-3 text-right">
                      {line.quantity}
                    </td>

                    <td className="p-3 text-right">
                      {money(line.unitPrice)}
                    </td>

                    <td className="p-3 text-right">
                      {money(
                        line.lineTotal ??
                        Number(line.unitPrice) *
                        Number(line.quantity)
                      )}
                    </td>
                  </tr>
                ))}

              </tbody>

            </table>

            {(
              !Array.isArray(createdBill.items) ||
              createdBill.items.length === 0
            ) && (
              <p className="p-3 text-sm text-amber-700">
                Saved invoice items are not returned
                by the backend. Update the bill response.
              </p>
            )}

          </div>

          {/* ================================== */}
          {/* EXISTING SALES BILLING CREDIT */}
          {/* ================================== */}

          {isCreditBill && (
            <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-5">

              <div className="flex items-center gap-2">

                {isCreditPaid ? (
                  <CheckCircle2
                    size={20}
                    className="text-green-600"
                  />
                ) : (
                  <CreditCard
                    size={20}
                    className="text-[#3654FF]"
                  />
                )}

                <h3 className="font-bold text-[#17265B]">
                  Sales Billing Credit Balance
                </h3>

              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">

                <div className="rounded-xl bg-white p-4">

                  <p className="text-xs text-slate-500">
                    Confirmed Cash
                  </p>

                  <p className="mt-2 text-xl font-bold text-green-700">
                    {money(confirmedCash)}
                  </p>

                </div>

                <div className="rounded-xl bg-white p-4">

                  <p className="text-xs text-slate-500">
                    Outstanding Credit
                  </p>

                  <p className="mt-2 text-xl font-bold text-rose-600">
                    {money(remainingBalance)}
                  </p>

                </div>

              </div>

              {hasOutstandingCredit ? (
                <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">

                  <AlertCircle
                    size={18}
                    className="mt-0.5 shrink-0"
                  />

                  <p>
                    Invoice INV-{createdBill.id}
                    {" "}
                    has an unpaid balance.
                    The Sales Manager can collect
                    this amount later and record
                    it against the same invoice.
                  </p>

                </div>
              ) : (
                <p className="mt-4 flex items-center gap-2 text-sm font-bold text-green-700">
                  <CheckCircle2 size={18} />
                  This credit invoice is fully paid.
                </p>
              )}

              {typeof onViewCreditBalances ===
                "function" && (
                <button
                  type="button"
                  onClick={onViewCreditBalances}
                  className="mt-4 rounded-xl border border-blue-300 bg-white px-4 py-3 text-sm font-bold text-[#3654FF]"
                >
                  View Credit Balances
                </button>
              )}

            </div>
          )}

          {/* ================================== */}
          {/* RECORD ACTUAL CASH RECEIVED */}
          {/* ================================== */}

          {["CASH", "CREDIT"].includes(
            createdBill.paymentMethod
          ) &&
            Number(
              createdBill.remainingBalance
            ) > 0 && (

            <div className="mt-6 rounded-xl border border-green-200 p-5">

              <h3 className="flex items-center gap-2 font-bold">

                <Wallet
                  size={18}
                  className="text-green-600"
                />

                Record Actual Cash Received
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Confirm only after receiving
                physical cash from the customer.
              </p>

              <input
                type="number"
                step="0.01"
                min="0.01"
                max={
                  createdBill.remainingBalance
                }
                value={cashAmount}
                onChange={(event) =>
                  setCashAmount(
                    event.target.value
                  )
                }
                placeholder="Enter received amount"
                className={
                  inputClass +
                  " mt-4"
                }
              />

              <button
                type="button"
                onClick={receiveCash}
                disabled={
                  confirmingCash ||
                  !cashAmount
                }
                className="mt-4 w-full rounded-xl bg-green-600 px-5 py-3 font-bold text-white disabled:opacity-50"
              >
                {confirmingCash
                  ? "Confirming..."
                  : "Confirm Cash Received"}
              </button>

              {isCreditBill && (
                <p className="mt-3 text-xs text-slate-500">
                  Partial cash payments reduce
                  the credit balance. The
                  remaining balance stays linked
                  to invoice INV-{createdBill.id}.
                </p>
              )}

            </div>
          )}

          {/* ================================== */}
          {/* EXISTING BANK TRANSFER PAYMENT */}
          {/* ================================== */}

          {createdBill.paymentMethod ===
            "BANK_TRANSFER" && (

            <DirectBankTransferPayment
              key={`bank-${createdBill.id}`}
              bill={createdBill}
              onSubmitted={
                handlePaymentEvidenceSubmitted
              }
              onPaymentStatusChanged={
                refreshSavedBill
              }
            />

          )}

          {/* ================================== */}
          {/* EXISTING CHEQUE PAYMENT */}
          {/* ================================== */}

          {createdBill.paymentMethod ===
            "CHEQUE" && (

            <DirectChequePayment
              key={`cheque-${createdBill.id}`}
              bill={createdBill}
              onSubmitted={
                handlePaymentEvidenceSubmitted
              }
              onPaymentStatusChanged={
                refreshSavedBill
              }
            />

          )}

          {/* ================================== */}
          {/* EXISTING PDF ACTIONS */}
          {/* ================================== */}

          <div className="mt-6 grid gap-3 sm:grid-cols-2">

            <button
              type="button"
              onClick={downloadPDF}
              disabled={generatingPDF}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#3654FF] px-5 py-3 font-bold text-white hover:bg-[#2942D2] disabled:opacity-50"
            >
              <Download size={18} />

              {generatingPDF
                ? "Generating Latest Invoice..."
                : "Download Invoice PDF"}
            </button>

            <button
              type="button"
              onClick={sharePDF}
              disabled={generatingPDF}
              className="flex items-center justify-center gap-2 rounded-xl bg-[#EEF1FF] px-5 py-3 font-bold text-[#17265B] hover:bg-[#DDE3FF] disabled:opacity-50"
            >
              <Share2 size={18} />

              {generatingPDF
                ? "Preparing Invoice..."
                : "Share Invoice"}
            </button>

          </div>

          {/* ================================== */}
          {/* CREATE ANOTHER BILL */}
          {/* ================================== */}

          <button
            type="button"
            onClick={startNewBill}
            disabled={generatingPDF}
            className="mt-5 w-full rounded-xl border border-slate-300 px-5 py-3 font-semibold text-[#17265B] hover:bg-slate-50 disabled:opacity-50"
          >
            Create Another Bill
          </button>

        </>
      )}

    </section>
  );
}
