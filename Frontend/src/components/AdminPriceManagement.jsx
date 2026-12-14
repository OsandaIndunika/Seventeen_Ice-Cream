
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
  } from "react";
  
  import {
    Tag,
    Store,
    IceCreamCone,
    History,
    Search,
    RefreshCw,
    Pencil,
    X,
    Save,
    Loader2,
    AlertTriangle,
    CheckCircle2,
    ArrowRight,
    ArrowUpRight,
    ArrowDownRight,
    ShieldCheck,
    Package,
    CalendarDays,
    Wallet,
  } from "lucide-react";
  
  import {
    getWholesalePrices,
    getRetailPrices,
    getServingOptionPrices,
    getPriceHistory,
    updateWholesalePrice,
    updateRetailPrice,
    updateServingOptionPrice,
    formatPrice,
  } from "../services/adminPriceApi";
  
  // =====================================================
  // SEVENTEEN ICE CREAM THEME
  // =====================================================
  
  const THEME = {
    primary: "#3654FF",
    navy: "#17265B",
    cream: "#FFF9F3",
    white: "#FFFFFF",
    lightBlue: "#EDF1FF",
    border: "#E5EAF5",
    muted: "#71809C",
    green: "#17A778",
    red: "#E35D6A",
  };
  
  // PostgreSQL NUMERIC(12, 2).
  
  const MAX_PRICE = 9999999999.99;
  
  // =====================================================
  // SHARED STYLES
  // =====================================================
  
  const cardClass =
    "rounded-[22px] border border-[#E5EAF5] " +
    "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  const inputClass =
    "w-full rounded-xl border border-[#E5EAF5] " +
    "bg-white px-4 py-3 text-sm text-[#17265B] " +
    "outline-none transition focus:border-[#3654FF] " +
    "focus:ring-2 focus:ring-[#3654FF]/15";
  
  const primaryButton =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl bg-[#3654FF] px-5 py-3 text-sm " +
    "font-bold text-white transition hover:bg-[#2845E5] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  const secondaryButton =
    "inline-flex items-center justify-center gap-2 " +
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-4 py-3 text-sm font-semibold text-[#17265B] " +
    "transition hover:bg-[#EDF1FF] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  // =====================================================
  // PRICE MANAGEMENT TABS
  // =====================================================
  
  const TABS = [
    {
      id: "wholesale",
      label: "Wholesale Prices",
      icon: Package,
    },
    {
      id: "retail",
      label: "Retail Prices",
      icon: Store,
    },
    {
      id: "serving",
      label: "Cones & Waffle Cups",
      icon: IceCreamCone,
    },
    {
      id: "history",
      label: "Price History",
      icon: History,
    },
  ];
  
  // =====================================================
  // PRODUCT SIZE FALLBACKS
  //
  // Used for display only.
  // Actual prices always come from PostgreSQL.
  // =====================================================
  
  const PRODUCT_SIZES = {
    "1l-tub": "1 Litre",
    "2l-tub": "2 Litres",
    "4l-bag": "4 Litres",
    "500ml-tub": "500ml",
    "ice-cream-cup": "80ml",
    "ice-packet": "1 packet",
    popsicle: "1 piece",
    "yoghurt-drink": "1 bottle",
  };
  
  const PRODUCT_NAMES = {
    "1l-tub": "Ice Cream Tub",
    "2l-tub": "Ice Cream Tub",
    "4l-bag": "Ice Cream Bag",
    "500ml-tub": "Ice Cream Tub",
    "ice-cream-cup": "Ice Cream Cup",
    "ice-packet": "Ice Packet",
    popsicle: "Popsicle",
    "yoghurt-drink": "Yoghurt Drink",
  };
  
  // =====================================================
  // GENERAL HELPERS
  // =====================================================
  
  function textOf(value) {
    return String(value ?? "").trim();
  }
  
  function normalizeText(value) {
    return textOf(value).toLowerCase();
  }
  
  function firstText(...values) {
    for (const value of values) {
      const result = textOf(value);
  
      if (result) {
        return result;
      }
    }
  
    return "";
  }
  
  function priceOf(value) {
    if (
      value === null ||
      value === undefined ||
      value === "" ||
      typeof value === "boolean"
    ) {
      return null;
    }
  
    const amount = Number(value);
  
    return Number.isFinite(amount)
      ? amount
      : null;
  }
  
  // =====================================================
  // PRICE VALIDATION
  // =====================================================
  
  function isValidPrice(value) {
    const raw = textOf(value);
  
    if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
      return false;
    }
  
    const amount = Number(raw);
  
    return (
      Number.isFinite(amount) &&
      amount > 0 &&
      amount <= MAX_PRICE
    );
  }
  
  // =====================================================
  // FORMAT DATE AND TIME
  //
  // Sri Lankan timezone.
  // =====================================================
  
  function formatDateTime(value) {
    if (!value) {
      return "—";
    }
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return String(value);
    }
  
    return date.toLocaleString("en-LK", {
      timeZone: "Asia/Colombo",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  
  function formatDate(value) {
    if (!value) {
      return "";
    }
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return "";
    }
  
    return date.toLocaleDateString("en-CA", {
      timeZone: "Asia/Colombo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }
  
  // =====================================================
  // FORMAT PRICE DIFFERENCE
  // =====================================================
  
  function formatDifference(value) {
    if (
      value === null ||
      value === undefined ||
      !Number.isFinite(Number(value))
    ) {
      return "—";
    }
  
    const amount = Number(value);
  
    if (amount > 0) {
      return `+${formatPrice(amount)}`;
    }
  
    if (amount < 0) {
      return `-${formatPrice(Math.abs(amount))}`;
    }
  
    return formatPrice(0);
  }
  
  // =====================================================
  // FORMAT PERCENTAGE CHANGE
  // =====================================================
  
  function percentageChange(oldPrice, newPrice) {
    if (
      oldPrice === null ||
      newPrice === null ||
      oldPrice <= 0
    ) {
      return null;
    }
  
    return (
      ((newPrice - oldPrice) / oldPrice) * 100
    );
  }
  
  // =====================================================
  // PRODUCT DISPLAY
  //
  // Supports existing camelCase response fields
  // and original database fields in sourceData.
  // =====================================================
  
  function productIdOf(row) {
    return firstText(
      row?.productId,
      row?.product_id,
      row?.sourceData?.product_id
    );
  }
  
  function productNameOf(row) {
    const productId = productIdOf(row);
  
    return firstText(
      row?.productName,
      row?.name,
      row?.product_name,
      row?.sourceData?.product_name,
      row?.sourceData?.name,
      row?.sourceData?.display_name,
      row?.sourceData?.option_name,
      row?.sourceData?.serving_name,
      PRODUCT_NAMES[productId],
      productId,
      "Product"
    );
  }
  
  function productSizeOf(row) {
    return firstText(
      row?.size,
      row?.productSize,
      row?.sourceData?.size,
      row?.sourceData?.product_size,
      PRODUCT_SIZES[productIdOf(row)]
    );
  }
  
  function flavourOf(row) {
    return firstText(
      row?.flavour,
      row?.sourceData?.flavour
    );
  }
  
  // =====================================================
  // PRICE STATUS
  // =====================================================
  
  function activeOf(row) {
    const value =
      row?.active ??
      row?.sourceData?.active ??
      row?.sourceData?.is_active ??
      row?.sourceData?.enabled;
  
    if (value === null || value === undefined) {
      return null;
    }
  
    return (
      value === true ||
      value === 1 ||
      value === "true" ||
      value === "1"
    );
  }
  
  // =====================================================
  // OUTLET DISPLAY
  // =====================================================
  
  function outletIdOf(row) {
    return (
      row?.outletId ??
      row?.outlet_id ??
      row?.sourceData?.outlet_id ??
      null
    );
  }
  
  function outletNameOf(row) {
    const id = outletIdOf(row);
  
    return firstText(
      row?.outletName,
      row?.outlet_name,
      row?.sourceData?.outlet_name,
      id !== null ? `Outlet ${id}` : "",
      "Outlet not specified"
    );
  }
  
  // =====================================================
  // NORMALIZE WHOLESALE PRICE RECORDS
  //
  // Source:
  // public.wholesale_price_catalog
  //
  // Identity:
  // product_id + flavour
  //
  // The base price in wholesale_products
  // is not used for wholesale billing.
  // =====================================================
  
  function normalizeWholesale(row) {
    const productId = productIdOf(row);
    const flavour = flavourOf(row);
  
    const currentPrice = priceOf(
      row.wholesalePrice ??
        row.unitPrice ??
        row.unit_price
    );
  
    return {
      key: JSON.stringify([
        "wholesale",
        productId,
        flavour,
      ]),
  
      category: "wholesale",
  
      productId,
  
      priceId: row.priceId ?? null,
  
      productName: productNameOf(row),
  
      size: productSizeOf(row),
  
      flavour,
  
      currentPrice,
  
      active: activeOf(row),
  
      updatedAt:
        row.priceUpdatedAt ??
        row.updatedAt ??
        row.updated_at ??
        null,
  
      sourceTable: "wholesale_price_catalog",
  
      sourceData: row,
    };
  }
  
  // =====================================================
  // NORMALIZE PACKAGED RETAIL PRICE RECORDS
  //
  // Source:
  // public.outlet_pos_retail_prices
  //
  // Identity:
  // Actual encoded priceId returned by backend.
  //
  // Different outlets may have different prices.
  // =====================================================
  
  function normalizeRetail(row) {
    const productId = productIdOf(row);
  
    const outletId = outletIdOf(row);
  
    const flavour = flavourOf(row);
  
    return {
      key: JSON.stringify([
        "retail",
        row.priceId ??
          [outletId, productId, flavour],
      ]),
  
      category: "retail",
  
      productId,
  
      priceId: row.priceId ?? null,
  
      productName: productNameOf(row),
  
      size: productSizeOf(row),
  
      flavour,
  
      outletId,
  
      outletName: outletNameOf(row),
  
      currentPrice: priceOf(
        row.retailPrice ??
          row.unitPrice ??
          row.unit_price ??
          row.sourceData?.unit_price
      ),
  
      active: activeOf(row),
  
      updatedAt:
        row.priceUpdatedAt ??
        row.updatedAt ??
        row.sourceData?.updated_at ??
        null,
  
      sourceTable: "outlet_pos_retail_prices",
  
      sourceData: row,
    };
  }
  
  // =====================================================
  // NORMALIZE CONE AND WAFFLE CUP PRICES
  //
  // Source:
  // public.outlet_pos_serving_options
  //
  // Serving prices are independent of packaged
  // wholesale and retail prices.
  // =====================================================
  
  function normalizeServing(row) {
    return {
      key: JSON.stringify([
        "serving",
        row.priceId ??
          row.id ??
          row.sourceData?.id ??
          row.code ??
          row.sourceData?.code,
      ]),
  
      category: "serving",
  
      priceId: row.priceId ?? null,
  
      servingOptionId:
        row.servingOptionId ??
        row.id ??
        row.sourceData?.id ??
        null,
  
      productName: productNameOf(row),
  
      code: firstText(
        row.code,
        row.sourceData?.code
      ),
  
      cornType: firstText(
        row.cornType,
        row.corn_type,
        row.sourceData?.corn_type
      ),
  
      flavourMode: firstText(
        row.flavourMode,
        row.flavour_mode,
        row.sourceData?.flavour_mode
      ),
  
      scoopCount:
        row.scoopCount ??
        row.scoop_count ??
        row.sourceData?.scoop_count ??
        null,
  
      currentPrice: priceOf(
        row.retailPrice ??
          row.unitPrice ??
          row.unit_price ??
          row.sourceData?.unit_price
      ),
  
      active: activeOf(row),
  
      updatedAt:
        row.priceUpdatedAt ??
        row.updatedAt ??
        row.sourceData?.updated_at ??
        null,
  
      sourceTable: "outlet_pos_serving_options",
  
      sourceData: row,
    };
  }
  
  // =====================================================
  // NORMALIZE PRICE HISTORY
  //
  // No price change reason is displayed.
  //
  // Historical database records are preserved.
  // =====================================================
  
  function normalizeHistory(row) {
    const sourceKey =
      row.sourceKey &&
      typeof row.sourceKey === "object" &&
      !Array.isArray(row.sourceKey)
        ? row.sourceKey
        : {};
  
    const sourceTable = firstText(
      row.sourceTable,
      row.source_table
    );
  
    let category = "wholesale";
  
    if (
      sourceTable === "outlet_pos_serving_options"
    ) {
      category = "serving";
    } else if (
      sourceTable === "outlet_pos_retail_prices" ||
      textOf(row.priceType).toUpperCase() === "RETAIL"
    ) {
      category = "retail";
    }
  
    const oldPrice = priceOf(
      row.oldPrice ?? row.old_price
    );
  
    const newPrice = priceOf(
      row.newPrice ?? row.new_price
    );
  
    const difference =
      oldPrice !== null && newPrice !== null
        ? newPrice - oldPrice
        : null;
  
    return {
      key: String(
        row.historyId ??
          row.id ??
          JSON.stringify([
            sourceTable,
            sourceKey,
            row.changedAt,
          ])
      ),
  
      historyId: row.historyId ?? row.id,
  
      category,
  
      sourceTable,
  
      sourceKey,
  
      productId: firstText(
        row.productId,
        row.product_id,
        sourceKey.product_id
      ),
  
      productName: firstText(
        row.productName,
        row.product_name
      ),
  
      size: firstText(
        row.size,
        PRODUCT_SIZES[
          row.productId ?? sourceKey.product_id
        ]
      ),
  
      flavour: firstText(
        row.flavour,
        sourceKey.flavour
      ),
  
      outletId:
        row.outletId ??
        sourceKey.outlet_id ??
        null,
  
      oldPrice,
  
      newPrice,
  
      difference,
  
      changedBy: firstText(
        row.changedBy,
        row.changed_by_name,
        "Administrator"
      ),
  
      changedAt:
        row.changedAt ??
        row.changed_at ??
        null,
    };
  }
  
  // =====================================================
  // CATEGORY LABEL
  // =====================================================
  
  function categoryLabel(category) {
    switch (category) {
      case "wholesale":
        return "Wholesale";
  
      case "retail":
        return "Retail Product";
  
      case "serving":
        return "Cone / Waffle Cup";
  
      default:
        return "Price";
    }
  }
  
  // =====================================================
  // SERVING FLAVOUR MODE DISPLAY
  // =====================================================
  
  function flavourModeLabel(value) {
    switch (textOf(value).toUpperCase()) {
      case "SINGLE":
        return "Single Flavour";
  
      case "MIXED":
        return "Mixed Flavours";
  
      case "ANY":
        return "Any Allowed Flavours";
  
      default:
        return value || "—";
    }
  }
  
  // =====================================================
  // CHECK WHETHER A RECORD CAN BE EDITED
  //
  // Wholesale uses product ID and flavour.
  //
  // Retail and serving options require the actual
  // encoded priceId supplied by the backend.
  //
  // Missing prices are not automatically created.
  // =====================================================
  
  function canEditPrice(record) {
    if (
      !record ||
      record.currentPrice === null ||
      !isValidPrice(record.currentPrice)
    ) {
      return false;
    }
  
    if (record.category === "wholesale") {
      return Boolean(
        record.productId && record.flavour
      );
    }
  
    return Boolean(
      record.priceId !== null &&
        record.priceId !== undefined &&
        textOf(record.priceId)
    );
  }
  
  // =====================================================
  // SUMMARY CARD
  // =====================================================
  
  function SummaryCard({
    icon: Icon,
    title,
    value,
    description,
    tone = "blue",
  }) {
    const tones = {
      blue: "bg-[#EDF1FF] text-[#3654FF]",
      green: "bg-emerald-50 text-emerald-600",
      navy: "bg-slate-100 text-[#17265B]",
      amber: "bg-amber-50 text-amber-600",
    };
  
    return (
      <div className={`${cardClass} p-5`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#71809C]">
              {title}
            </p>
  
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-[#17265B]">
              {value}
            </p>
          </div>
  
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${
              tones[tone] || tones.blue
            }`}
          >
            <Icon size={23} />
          </div>
        </div>
  
        <p className="mt-3 text-xs leading-5 text-[#71809C]">
          {description}
        </p>
      </div>
    );
  }
  
  // =====================================================
  // ACTIVE STATUS
  // =====================================================
  
  function ActiveStatus({ active }) {
    if (active === null || active === undefined) {
      return (
        <span className="text-xs text-slate-400">
          —
        </span>
      );
    }
  
    return (
      <span
        className={
          "inline-flex whitespace-nowrap rounded-full " +
          "px-3 py-1.5 text-xs font-bold " +
          (active
            ? "bg-emerald-50 text-emerald-700"
            : "bg-slate-100 text-slate-500")
        }
      >
        {active ? "Active" : "Inactive"}
      </span>
    );
  }
  
  // =====================================================
  // CATEGORY LABEL COMPONENT
  // =====================================================
  
  function CategoryLabel({ category }) {
    const classes = {
      wholesale: "bg-[#EDF1FF] text-[#3654FF]",
      retail: "bg-emerald-50 text-emerald-700",
      serving: "bg-amber-50 text-amber-700",
    };
  
    return (
      <span
        className={`inline-flex whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold ${
          classes[category] ||
          "bg-slate-100 text-slate-600"
        }`}
      >
        {categoryLabel(category)}
      </span>
    );
  }
  
  // =====================================================
  // PRICE CHANGE DISPLAY
  // =====================================================
  
  function DifferenceDisplay({ difference }) {
    if (
      difference === null ||
      difference === undefined
    ) {
      return (
        <span className="text-slate-400">
          —
        </span>
      );
    }
  
    const amount = Number(difference);
  
    return (
      <span
        className={
          "inline-flex items-center gap-1 whitespace-nowrap font-bold " +
          (amount > 0
            ? "text-emerald-700"
            : amount < 0
              ? "text-red-600"
              : "text-slate-500")
        }
      >
        {amount > 0 && (
          <ArrowUpRight size={15} />
        )}
  
        {amount < 0 && (
          <ArrowDownRight size={15} />
        )}
  
        {formatDifference(amount)}
      </span>
    );
  }
  
  // =====================================================
  // EMPTY TABLE
  // =====================================================
  
  function EmptyTable({
    columns,
    loading,
    message,
  }) {
    return (
      <tr>
        <td
          colSpan={columns}
          className="px-5 py-12 text-center"
        >
          {loading ? (
            <Loader2
              size={26}
              className="mx-auto animate-spin text-[#3654FF]"
            />
          ) : (
            <Search
              size={27}
              className="mx-auto text-slate-300"
            />
          )}
  
          <p className="mt-3 text-sm text-[#71809C]">
            {loading
              ? "Loading current prices..."
              : message}
          </p>
        </td>
      </tr>
    );
  }
  
  // =====================================================
  // PRICE EDIT BUTTON
  // =====================================================
  
  function EditPriceButton({
    record,
    onEdit,
    disabled,
  }) {
    const editable = canEditPrice(record);
  
    return (
      <button
        type="button"
        onClick={() => onEdit(record)}
        disabled={disabled || !editable}
        title={
          editable
            ? "Edit selling price"
            : "A valid existing price record is required"
        }
        className={
          "inline-flex items-center justify-center gap-2 " +
          "whitespace-nowrap rounded-lg border " +
          "border-[#DCE5FF] bg-[#EDF1FF] px-3 py-2 " +
          "text-xs font-bold text-[#3654FF] transition " +
          "hover:bg-[#E0E7FF] disabled:cursor-not-allowed " +
          "disabled:opacity-40"
        }
      >
        <Pencil size={14} />
        Edit Price
      </button>
    );
  }
  
  // =====================================================
  // PRICE EDIT MODAL
  //
  // No reason field.
  //
  // Existing price is read-only.
  //
  // Payload contains only:
  // expectedPrice
  // newPrice
  //
  // Wholesale additionally uses product ID
  // and flavour through the API service.
  // =====================================================
  
  function PriceEditModal({
    record,
    newPrice,
    setNewPrice,
    onClose,
    onSave,
    saving,
    error,
    stalePrice,
  }) {
    const oldPrice = record.currentPrice;
  
    const valid = isValidPrice(newPrice);
  
    const amount = valid
      ? Number(newPrice)
      : null;
  
    const difference =
      amount !== null
        ? Math.round(
            (amount - oldPrice) * 100
          ) / 100
        : null;
  
    const percentage = percentageChange(
      oldPrice,
      amount
    );
  
    const unchanged =
      valid && amount === oldPrice;
  
    const newPriceInput = useRef(null);
  
    useEffect(() => {
      newPriceInput.current?.focus();
    }, []);
  
    useEffect(() => {
      function handleKeyDown(event) {
        if (
          event.key === "Escape" &&
          !saving
        ) {
          onClose();
        }
      }
  
      window.addEventListener(
        "keydown",
        handleKeyDown
      );
  
      return () =>
        window.removeEventListener(
          "keydown",
          handleKeyDown
        );
    }, [onClose, saving]);
  
    return (
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-[#17265B]/55 p-4 backdrop-blur-sm"
        onClick={(event) => {
          if (
            event.target === event.currentTarget &&
            !saving
          ) {
            onClose();
          }
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-price-title"
          className="my-auto w-full max-w-xl overflow-hidden rounded-[26px] border border-[#E5EAF5] bg-white shadow-2xl"
        >
          {/* MODAL HEADER */}
  
          <div className="flex items-center justify-between gap-3 bg-[#17265B] px-6 py-5 text-white">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-white/10 p-3">
                <Tag size={22} />
              </div>
  
              <div>
                <h3
                  id="edit-price-title"
                  className="text-lg font-extrabold"
                >
                  Update Selling Price
                </h3>
  
                <p className="mt-1 text-xs text-blue-200">
                  Administrator Price Management
                </p>
              </div>
            </div>
  
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              aria-label="Close price editor"
              className="rounded-lg p-2 text-white/80 hover:bg-white/10 disabled:opacity-40"
            >
              <X size={21} />
            </button>
          </div>
  
          <form
            onSubmit={onSave}
            className="space-y-5 p-6"
          >
            {/* SELECTED PRICE RECORD */}
  
            <div className="rounded-2xl border border-[#DCE5FF] bg-[#EDF1FF] p-4">
              <CategoryLabel
                category={record.category}
              />
  
              <h4 className="mt-3 text-lg font-extrabold text-[#17265B]">
                {record.productName}
              </h4>
  
              {record.size && (
                <p className="mt-1 text-sm text-[#71809C]">
                  Size: {record.size}
                </p>
              )}
  
              {record.flavour && (
                <p className="mt-1 text-sm font-semibold text-[#3654FF]">
                  {record.flavour}
                </p>
              )}
  
              {record.category === "retail" && (
                <p className="mt-2 text-sm text-[#71809C]">
                  {record.outletName}
                </p>
              )}
  
              {record.category === "serving" && (
                <p className="mt-2 text-sm text-[#71809C]">
                  {record.code || "Serving option"}
  
                  {record.scoopCount !== null &&
                    ` · ${record.scoopCount} scoop(s)`}
                </p>
              )}
            </div>
  
            {/* CURRENT AND NEW PRICE */}
  
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-bold">
                  Current Price (Rs.)
                </span>
  
                <input
                  type="text"
                  value={oldPrice.toFixed(2)}
                  readOnly
                  className={`${inputClass} bg-slate-50 font-semibold`}
                />
              </label>
  
              <label className="block">
                <span className="mb-2 block text-sm font-bold">
                  New Price (Rs.)
                </span>
  
                <input
                  ref={newPriceInput}
                  type="number"
                  min="0.01"
                  max={MAX_PRICE}
                  step="0.01"
                  value={newPrice}
                  onChange={(event) =>
                    setNewPrice(event.target.value)
                  }
                  placeholder="Enter new price"
                  disabled={saving || stalePrice}
                  required
                  className={`${inputClass} font-bold`}
                />
              </label>
            </div>
  
            {!valid && (
              <p className="text-xs font-semibold text-red-600">
                Enter a positive price with a maximum
                of two decimal places.
              </p>
            )}
  
            {/* PRICE CHANGE PREVIEW */}
  
            <div className="rounded-2xl border border-[#E5EAF5] bg-slate-50 p-4">
              <h4 className="mb-4 text-sm font-bold">
                Price Change Preview
              </h4>
  
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-[#71809C]">
                    Price Difference
                  </p>
  
                  <div className="mt-2 text-lg">
                    <DifferenceDisplay
                      difference={difference}
                    />
                  </div>
                </div>
  
                <div>
                  <p className="text-xs text-[#71809C]">
                    Percentage Change
                  </p>
  
                  <p
                    className={`mt-2 text-lg font-bold ${
                      percentage === null
                        ? "text-slate-400"
                        : percentage > 0
                          ? "text-emerald-700"
                          : percentage < 0
                            ? "text-red-600"
                            : "text-[#17265B]"
                    }`}
                  >
                    {percentage === null
                      ? "—"
                      : `${
                          percentage > 0 ? "+" : ""
                        }${percentage.toFixed(2)}%`}
                  </p>
                </div>
              </div>
  
              {valid && !unchanged && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-3 rounded-xl bg-white p-3 text-sm font-bold">
                  <span className="text-[#71809C] line-through">
                    {formatPrice(oldPrice)}
                  </span>
  
                  <ArrowRight
                    size={18}
                    className="text-[#3654FF]"
                  />
  
                  <span className="text-[#17265B]">
                    {formatPrice(amount)}
                  </span>
                </div>
              )}
            </div>
  
            {/* PRICE UPDATE INFORMATION */}
  
            <div className="flex items-start gap-3 rounded-xl bg-[#F4F7FF] p-4 text-xs leading-5 text-[#526589]">
              <ShieldCheck
                size={20}
                className="shrink-0 text-[#3654FF]"
              />
  
              <div>
                <p className="font-bold text-[#17265B]">
                  Price update information
                </p>
  
                <p className="mt-1">
                  {record.category === "wholesale"
                    ? "The updated price will be used for new wholesale orders and Sales Manager invoices after current prices are retrieved."
                    : record.category === "retail"
                      ? "The updated price will be used for new packaged product sales at the selected outlet."
                      : "The updated price will be used for new sales of this cone or waffle cup option."}
                </p>
  
                <p className="mt-1">
                  Previously completed orders and
                  invoices retain their original prices.
                </p>
              </div>
            </div>
  
            {/* UPDATE ERROR */}
  
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                <AlertTriangle
                  size={18}
                  className="shrink-0"
                />
  
                <span>{error}</span>
              </div>
            )}
  
            {stalePrice && (
              <p className="rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-700">
                Close this editor, refresh the price
                list and reopen the selected product
                before making another change.
              </p>
            )}
  
            {unchanged && !stalePrice && (
              <p className="text-center text-xs text-[#71809C]">
                Enter a different price to save an update.
              </p>
            )}
  
            {/* SAVE AND CANCEL */}
  
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className={secondaryButton}
              >
                Cancel
              </button>
  
              <button
                type="submit"
                disabled={
                  saving ||
                  stalePrice ||
                  !valid ||
                  unchanged
                }
                className={primaryButton}
              >
                {saving ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Save size={18} />
                )}
  
                {saving
                  ? "Saving Price..."
                  : "Save New Price"}
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }
  
  // =====================================================
  // MAIN ADMIN PRICE MANAGEMENT COMPONENT
  // =====================================================
  
  export default function AdminPriceManagement() {
    // ===================================================
    // DATA STATES
    // ===================================================
  
    const [wholesalePrices, setWholesalePrices] =
      useState([]);
  
    const [retailPrices, setRetailPrices] =
      useState([]);
  
    const [servingPrices, setServingPrices] =
      useState([]);
  
    const [priceHistory, setPriceHistory] =
      useState([]);
  
    // ===================================================
    // PAGE STATES
    // ===================================================
  
    const [activeTab, setActiveTab] =
      useState("wholesale");
  
    const [search, setSearch] =
      useState("");
  
    const [flavourFilter, setFlavourFilter] =
      useState("ALL");
  
    const [outletFilter, setOutletFilter] =
      useState("ALL");
  
    const [historyType, setHistoryType] =
      useState("ALL");
  
    const [historyDate, setHistoryDate] =
      useState("");
  
    // ===================================================
    // LOADING AND MESSAGE STATES
    // ===================================================
  
    const [loading, setLoading] =
      useState(true);
  
    const [refreshing, setRefreshing] =
      useState(false);
  
    const [saving, setSaving] =
      useState(false);
  
    const [lastUpdated, setLastUpdated] =
      useState(null);
  
    const [message, setMessage] =
      useState("");
  
    const [errors, setErrors] =
      useState({
        wholesale: "",
        retail: "",
        serving: "",
        history: "",
      });
  
    // ===================================================
    // EDIT PRICE STATES
    // ===================================================
  
    const [editingRecord, setEditingRecord] =
      useState(null);
  
    const [newPrice, setNewPrice] =
      useState("");
  
    const [editError, setEditError] =
      useState("");
  
    const [stalePrice, setStalePrice] =
      useState(false);
  
    const loadingRef = useRef(false);
  
    const savingRef = useRef(false);
  
    const activeLoadRef = useRef(null);
  
    // ===================================================
    // LOAD CURRENT PRICES
    //
    // Wholesale:
    // GET /api/wholesale/prices
    //
    // Retail:
    // GET /api/admin/prices/retail
    //
    // Serving:
    // GET /api/admin/prices/serving-options
    //
    // History:
    // GET /api/admin/prices/history
    //
    // Wholesale prices are loaded directly from
    // the existing flavour-specific catalogue.
    //
    // No dependency on wholesale_products.unit_price.
    // ===================================================
  
    const loadPrices = useCallback(async () => {
      if (loadingRef.current) {
        return activeLoadRef.current;
      }
  
      loadingRef.current = true;
  
      setRefreshing(true);
  
      const runLoad = async () => {
        try {
          const results =
            await Promise.allSettled([
              getWholesalePrices(),
  
              getRetailPrices(),
  
              getServingOptionPrices(),
  
              getPriceHistory(),
            ]);
  
          // =============================================
          // AUTHENTICATION FAILURE
          // =============================================
  
          const authFailure = results.find(
            (result) =>
              result.status === "rejected" &&
              [401, 403].includes(
                Number(result.reason?.status)
              )
          );
  
          if (authFailure) {
            const authMessage =
              Number(authFailure.reason?.status) === 401
                ? "Authentication required. Please log in again."
                : "Administrator permission is required.";
  
            setWholesalePrices([]);
            setRetailPrices([]);
            setServingPrices([]);
            setPriceHistory([]);
  
            setErrors({
              wholesale: authMessage,
              retail: authMessage,
              serving: authMessage,
              history: authMessage,
            });
  
            setLastUpdated(null);
  
            return false;
          }
  
          // =============================================
          // INDIVIDUAL PRICE ENDPOINT RESULTS
          //
          // One unavailable endpoint does not hide
          // the successfully loaded price lists.
          // =============================================
  
          const nextErrors = {
            wholesale: "",
            retail: "",
            serving: "",
            history: "",
          };
  
          let allSuccessful = true;
  
          function applyResult(
            result,
            category,
            setter,
            normalizer,
            fallback
          ) {
            try {
              if (result.status !== "fulfilled") {
                throw result.reason;
              }
  
              if (!Array.isArray(result.value)) {
                throw new Error(
                  "Invalid price API response."
                );
              }
  
              const records =
                result.value.map(normalizer);
  
              setter(records);
  
            } catch (error) {
              allSuccessful = false;
  
              nextErrors[category] =
                error?.message || fallback;
  
              setter([]);
            }
          }
  
          applyResult(
            results[0],
            "wholesale",
            setWholesalePrices,
            normalizeWholesale,
            "Unable to load wholesale prices."
          );
  
          applyResult(
            results[1],
            "retail",
            setRetailPrices,
            normalizeRetail,
            "Unable to load outlet retail prices."
          );
  
          applyResult(
            results[2],
            "serving",
            setServingPrices,
            normalizeServing,
            "Unable to load serving option prices."
          );
  
          applyResult(
            results[3],
            "history",
            setPriceHistory,
            normalizeHistory,
            "Unable to load price change history."
          );
  
          setErrors(nextErrors);
  
          setLastUpdated(
            allSuccessful
              ? new Date().toISOString()
              : null
          );
  
          return allSuccessful;
  
        } catch (error) {
          const failureMessage =
            error?.message ||
            "Unable to retrieve current prices.";
  
          setWholesalePrices([]);
          setRetailPrices([]);
          setServingPrices([]);
          setPriceHistory([]);
  
          setErrors({
            wholesale: failureMessage,
            retail: failureMessage,
            serving: failureMessage,
            history: failureMessage,
          });
  
          setLastUpdated(null);
  
          return false;
  
        } finally {
          loadingRef.current = false;
  
          activeLoadRef.current = null;
  
          setLoading(false);
  
          setRefreshing(false);
        }
      };
  
      const promise = runLoad();
  
      activeLoadRef.current = promise;
  
      return promise;
    }, []);
  
    // ===================================================
    // INITIAL PRICE LOADING
    // ===================================================
  
    useEffect(() => {
      loadPrices();
    }, [loadPrices]);
  
    // ===================================================
    // REFRESH WHEN RETURNING TO BROWSER
    //
    // Do not silently refresh the expected price
    // while an administrator is editing a record.
    // ===================================================
  
    useEffect(() => {
      function handleFocus() {
        if (
          !savingRef.current &&
          !editingRecord
        ) {
          loadPrices();
        }
      }
  
      window.addEventListener(
        "focus",
        handleFocus
      );
  
      return () =>
        window.removeEventListener(
          "focus",
          handleFocus
        );
    }, [loadPrices, editingRecord]);
  
    // ===================================================
    // WHOLESALE PRICE LOOKUP
    //
    // Used for displaying wholesale reference prices
    // beside outlet retail prices.
    //
    // Never modifies retail selling prices.
    // ===================================================
  
    const wholesaleLookup = useMemo(() => {
      const prices = new Map();
  
      for (const row of wholesalePrices) {
        const key = JSON.stringify([
          row.productId,
          normalizeText(row.flavour),
        ]);
  
        prices.set(key, row.currentPrice);
      }
  
      return prices;
    }, [wholesalePrices]);
  
    function matchingWholesalePrice(row) {
      const key = JSON.stringify([
        row.productId,
        normalizeText(row.flavour),
      ]);
  
      return wholesaleLookup.get(key) ?? null;
    }
  
    // ===================================================
    // IDENTIFY ACTUAL AVAILABLE OUTLETS
    //
    // No fixed outlet IDs.
    // Newly configured outlets appear dynamically.
    // ===================================================
  
    const outlets = useMemo(() => {
      const result = new Map();
  
      for (const row of retailPrices) {
        if (row.outletId === null) {
          continue;
        }
  
        result.set(
          String(row.outletId),
          {
            id: String(row.outletId),
            name: row.outletName,
          }
        );
      }
  
      return [...result.values()].sort(
        (first, second) =>
          first.name.localeCompare(
            second.name,
            undefined,
            { numeric: true }
          )
      );
    }, [retailPrices]);
  
    // ===================================================
    // AVAILABLE FLAVOURS
    // ===================================================
  
    const availableFlavours = useMemo(() => {
      const rows =
        activeTab === "retail"
          ? retailPrices
          : wholesalePrices;
  
      const result = new Set();
  
      for (const row of rows) {
        if (row.flavour) {
          result.add(row.flavour);
        }
      }
  
      return [...result].sort(
        (first, second) =>
          first.localeCompare(second)
      );
    }, [
      activeTab,
      wholesalePrices,
      retailPrices,
    ]);
  
    // ===================================================
    // SORT AND FILTER WHOLESALE PRICES
    // ===================================================
  
    const filteredWholesale = useMemo(() => {
      const query = normalizeText(search);
  
      return wholesalePrices
        .filter((row) => {
          const searchable = [
            row.productId,
            row.productName,
            row.size,
            row.flavour,
            row.currentPrice,
          ]
            .join(" ")
            .toLowerCase();
  
          return (
            searchable.includes(query) &&
            (
              flavourFilter === "ALL" ||
              row.flavour === flavourFilter
            )
          );
        })
        .sort(
          (first, second) =>
            first.productId.localeCompare(
              second.productId
            ) ||
            first.flavour.localeCompare(
              second.flavour
            )
        );
    }, [
      wholesalePrices,
      search,
      flavourFilter,
    ]);
  
    // ===================================================
    // SORT AND FILTER RETAIL PRICES
    // ===================================================
  
    const filteredRetail = useMemo(() => {
      const query = normalizeText(search);
  
      return retailPrices
        .filter((row) => {
          const searchable = [
            row.productId,
            row.productName,
            row.size,
            row.flavour,
            row.outletName,
            row.currentPrice,
          ]
            .join(" ")
            .toLowerCase();
  
          return (
            searchable.includes(query) &&
            (
              flavourFilter === "ALL" ||
              row.flavour === flavourFilter
            ) &&
            (
              outletFilter === "ALL" ||
              String(row.outletId) === outletFilter
            )
          );
        })
        .sort(
          (first, second) =>
            String(first.outletId).localeCompare(
              String(second.outletId),
              undefined,
              { numeric: true }
            ) ||
            first.productId.localeCompare(
              second.productId
            ) ||
            first.flavour.localeCompare(
              second.flavour
            )
        );
    }, [
      retailPrices,
      search,
      flavourFilter,
      outletFilter,
    ]);
  
    // ===================================================
    // SORT AND FILTER SERVING OPTIONS
    // ===================================================
  
    const filteredServing = useMemo(() => {
      const query = normalizeText(search);
  
      return servingPrices
        .filter((row) => {
          const searchable = [
            row.productName,
            row.code,
            row.cornType,
            row.flavourMode,
            row.scoopCount,
            row.currentPrice,
          ]
            .join(" ")
            .toLowerCase();
  
          return searchable.includes(query);
        })
        .sort(
          (first, second) =>
            (first.currentPrice ?? 0) -
            (second.currentPrice ?? 0) ||
            first.productName.localeCompare(
              second.productName
            )
        );
    }, [servingPrices, search]);
  
    // ===================================================
    // RESOLVE HISTORY PRODUCT NAMES
    //
    // Supports serving options without a
    // wholesale product ID.
    // ===================================================
  
    const resolvedHistory = useMemo(() => {
      return priceHistory.map((row) => {
        let productName = row.productName;
  
        if (
          !productName &&
          row.category === "serving"
        ) {
          const optionId = row.sourceKey?.id;
  
          const serving = servingPrices.find(
            (item) =>
              optionId !== null &&
              optionId !== undefined &&
              String(item.servingOptionId) ===
                String(optionId)
          );
  
          productName =
            serving?.productName ||
            (
              optionId != null
                ? `Serving Option #${optionId}`
                : "Serving Option"
            );
        }
  
        if (!productName) {
          productName =
            PRODUCT_NAMES[row.productId] ||
            row.productId ||
            "Price Record";
        }
  
        return {
          ...row,
          productName,
        };
      });
    }, [priceHistory, servingPrices]);
  
    // ===================================================
    // FILTER PRICE HISTORY
    // ===================================================
  
    const filteredHistory = useMemo(() => {
      const query = normalizeText(search);
  
      return resolvedHistory.filter((row) => {
        const searchable = [
          row.productName,
          row.productId,
          row.size,
          row.flavour,
          row.changedBy,
          categoryLabel(row.category),
          row.oldPrice,
          row.newPrice,
          row.outletId,
        ]
          .join(" ")
          .toLowerCase();
  
        return (
          searchable.includes(query) &&
          (
            historyType === "ALL" ||
            row.category === historyType
          ) &&
          (
            !historyDate ||
            formatDate(row.changedAt) === historyDate
          )
        );
      });
    }, [
      resolvedHistory,
      search,
      historyType,
      historyDate,
    ]);
  
    // ===================================================
    // CHANGE ACTIVE TAB
    // ===================================================
  
    function changeTab(tab) {
      if (savingRef.current) {
        return;
      }
  
      setActiveTab(tab);
  
      setSearch("");
  
      setFlavourFilter("ALL");
  
      setOutletFilter("ALL");
  
      setHistoryType("ALL");
  
      setHistoryDate("");
  
      setMessage("");
    }
  
    // ===================================================
    // OPEN PRICE EDITOR
    // ===================================================
  
    function openPriceEditor(record) {
      if (
        savingRef.current ||
        loadingRef.current ||
        errors[record.category] ||
        !canEditPrice(record)
      ) {
        return;
      }
  
      // Preserve expected price as displayed when
      // the administrator opens the editor.
  
      setEditingRecord({
        ...record,
      });
  
      setNewPrice(
        record.currentPrice.toFixed(2)
      );
  
      setEditError("");
  
      setStalePrice(false);
  
      setMessage("");
    }
  
    // ===================================================
    // CLOSE PRICE EDITOR
    // ===================================================
  
    const closePriceEditor = useCallback(() => {
      if (savingRef.current) {
        return;
      }
  
      setEditingRecord(null);
  
      setNewPrice("");
  
      setEditError("");
  
      setStalePrice(false);
    }, []);
  
    // ===================================================
    // SAVE UPDATED PRICE
    //
    // WHOLESALE:
    // Product ID + flavour.
    //
    // RETAIL:
    // Existing encoded priceId.
    //
    // SERVING:
    // Existing encoded priceId.
    //
    // No price change reason.
    //
    // Historical invoice prices are not modified
    // by this component.
    //
    // No optimistic frontend price update.
    // Reload actual database values after saving.
    // ===================================================
  
    async function savePrice(event) {
      event.preventDefault();
  
      if (
        savingRef.current ||
        !editingRecord ||
        stalePrice
      ) {
        return;
      }
  
      setEditError("");
  
      setMessage("");
  
      if (!isValidPrice(newPrice)) {
        setEditError(
          "Enter a valid positive price with no more " +
          "than two decimal places."
        );
  
        return;
      }
  
      if (!canEditPrice(editingRecord)) {
        setEditError(
          "The selected price record is invalid."
        );
  
        return;
      }
  
      const expectedPrice =
        editingRecord.currentPrice;
  
      const amount = Number(newPrice);
  
      if (amount === expectedPrice) {
        setEditError(
          "The selling price is unchanged."
        );
  
        return;
      }
  
      // =============================================
      // CONFIRM ADMIN PRICE CHANGE
      // =============================================
  
      const confirmation = [
        "Confirm selling price update?",
        "",
        `Category: ${categoryLabel(
          editingRecord.category
        )}`,
        `Product: ${editingRecord.productName}`,
        editingRecord.size
          ? `Size: ${editingRecord.size}`
          : "",
        editingRecord.flavour
          ? `Flavour: ${editingRecord.flavour}`
          : "",
        editingRecord.outletName
          ? `Outlet: ${editingRecord.outletName}`
          : "",
        "",
        `Current price: ${formatPrice(
          expectedPrice
        )}`,
        `New price: ${formatPrice(amount)}`,
        "",
        "The new price will apply to future transactions.",
      ]
        .filter(
          (line) => line !== null
        )
        .join("\n");
  
      if (!window.confirm(confirmation)) {
        return;
      }
  
      const payload = {
        expectedPrice,
        newPrice: amount,
      };
  
      savingRef.current = true;
  
      setSaving(true);
  
      try {
        let result;
  
        // ===========================================
        // UPDATE WHOLESALE CATALOGUE PRICE
        // ===========================================
  
        if (
          editingRecord.category === "wholesale"
        ) {
          result = await updateWholesalePrice(
            editingRecord.productId,
            editingRecord.flavour,
            payload
          );
  
        // ===========================================
        // UPDATE OUTLET PACKAGED RETAIL PRICE
        // ===========================================
  
        } else if (
          editingRecord.category === "retail"
        ) {
          result = await updateRetailPrice(
            editingRecord.priceId,
            payload
          );
  
        // ===========================================
        // UPDATE CONE / WAFFLE CUP PRICE
        // ===========================================
  
        } else if (
          editingRecord.category === "serving"
        ) {
          result = await updateServingOptionPrice(
            editingRecord.priceId,
            payload
          );
  
        } else {
          throw new Error(
            "Unsupported price category."
          );
        }
  
        if (result?.success !== true) {
          throw new Error(
            result?.message ||
            "The server did not confirm the price update."
          );
        }
  
        // ===========================================
        // VERIFY RETURNED PRICE WHEN PROVIDED
        // ===========================================
  
        const returnedPrice =
          result.newPrice ??
          result.unitPrice ??
          result.product?.unitPrice ??
          null;
  
        if (
          returnedPrice !== null &&
          priceOf(returnedPrice) !== amount
        ) {
          throw new Error(
            "The returned selling price does not match " +
            "the requested price. Verify the current " +
            "database price before retrying."
          );
        }
  
        const productLabel = [
          editingRecord.productName,
          editingRecord.size,
          editingRecord.flavour,
        ]
          .filter(Boolean)
          .join(" · ");
  
        const successMessage =
          result.changed === false
            ? `${productLabel}: The price is unchanged.`
            : `${productLabel} price updated from ` +
              `${formatPrice(expectedPrice)} to ` +
              `${formatPrice(amount)} successfully.`;
  
        // Close editor only after server confirmation.
  
        setEditingRecord(null);
  
        setNewPrice("");
  
        setEditError("");
  
        setStalePrice(false);
  
        setMessage(successMessage);
  
        // Retrieve actual committed database prices.
  
        const refreshed = await loadPrices();
  
        if (!refreshed) {
          setMessage(
            successMessage +
            " Some price lists could not be refreshed. " +
            "Use Refresh Prices to verify the latest records."
          );
        }
  
      } catch (error) {
        const status = Number(error?.status);
  
        const uncertain =
          !status || status >= 500;
  
        if (status === 409 || uncertain) {
          // Do not automatically retry uncertain updates.
          //
          // The previous update may already have
          // reached the database.
  
          setStalePrice(true);
  
          setEditError(
            (
              error?.message ||
              "The current price could not be confirmed."
            ) +
            " Refresh the price list before making " +
            "another update."
          );
  
          await loadPrices();
  
        } else if (
          status === 401 ||
          status === 403
        ) {
          setStalePrice(true);
  
          setEditError(
            error?.message ||
            "Administrator authentication is required."
          );
  
          await loadPrices();
  
        } else {
          setEditError(
            error?.message ||
            "Unable to update the selling price."
          );
        }
  
      } finally {
        savingRef.current = false;
  
        setSaving(false);
      }
    }
  
    // ===================================================
    // PAGE SUMMARY
    // ===================================================
  
    const currentTabCount =
      activeTab === "wholesale"
        ? filteredWholesale.length
        : activeTab === "retail"
          ? filteredRetail.length
          : activeTab === "serving"
            ? filteredServing.length
            : filteredHistory.length;
  
    const totalTabCount =
      activeTab === "wholesale"
        ? wholesalePrices.length
        : activeTab === "retail"
          ? retailPrices.length
          : activeTab === "serving"
            ? servingPrices.length
            : priceHistory.length;
  
    const uniqueErrors = [
      ...new Set(
        Object.values(errors).filter(Boolean)
      ),
    ];
  
    const editDisabled =
      loading || refreshing || saving;
  
    // ===================================================
    // MAIN RENDER
    // ===================================================
  
    return (
      <section className="space-y-6 text-[#17265B]">
  
        {/* =============================================
            PAGE HERO
            ============================================= */}
  
        <div
          className="overflow-hidden rounded-[26px] px-6 py-7 text-white shadow-sm sm:px-8 sm:py-8"
          style={{
            backgroundColor: THEME.navy,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold text-blue-100">
                <IceCreamCone size={15} />
  
                Seventeen Ice Cream
              </div>
  
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Price Management
              </h2>
  
              <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100/85">
                View and manage wholesale selling
                prices, outlet retail prices and
                cone and waffle cup prices from
                the existing factory price catalogue.
              </p>
  
              <div className="mt-4 flex items-center gap-2 text-xs text-blue-200">
                <ShieldCheck size={16} />
  
                Administrator access only
              </div>
            </div>
  
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-xs font-semibold">
                <CalendarDays size={17} />
  
                {new Date().toLocaleDateString(
                  "en-GB",
                  {
                    timeZone: "Asia/Colombo",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }
                )}
              </div>
  
              <button
                type="button"
                onClick={() => loadPrices()}
                disabled={
                  refreshing ||
                  saving ||
                  Boolean(editingRecord)
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-[#17265B] transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  size={17}
                  className={
                    refreshing
                      ? "animate-spin"
                      : ""
                  }
                />
  
                Refresh Prices
              </button>
            </div>
          </div>
        </div>
  
        {/* =============================================
            LAST UPDATED
            ============================================= */}
  
        {lastUpdated && (
          <div className="flex items-center gap-2 text-xs text-[#71809C]">
            <RefreshCw size={13} />
  
            Last refreshed:{" "}
            {formatDateTime(lastUpdated)}
          </div>
        )}
  
        {/* =============================================
            LOADING INDICATOR
            ============================================= */}
  
        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-[#E5EAF5] bg-white p-4 text-sm text-[#71809C]">
            <Loader2
              size={19}
              className="animate-spin text-[#3654FF]"
            />
  
            Loading current factory selling prices...
          </div>
        )}
  
        {/* =============================================
            API ERROR MESSAGES
            ============================================= */}
  
        {uniqueErrors.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle
                size={21}
                className="shrink-0"
              />
  
              <div>
                <p className="font-bold">
                  Some price information could
                  not be loaded.
                </p>
  
                {uniqueErrors.map((error, index) => (
                  <p
                    key={`${index}-${error}`}
                    className="mt-2"
                  >
                    {error}
                  </p>
                ))}
  
                <p className="mt-2 text-xs">
                  Use Refresh Prices to retrieve
                  current database information.
                </p>
              </div>
            </div>
          </div>
        )}
  
        {/* =============================================
            SUCCESS MESSAGE
            ============================================= */}
  
        {message && (
          <div
            role="status"
            className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2
                size={20}
                className="shrink-0"
              />
  
              <span>{message}</span>
            </div>
  
            <button
              type="button"
              onClick={() => setMessage("")}
              aria-label="Dismiss notification"
            >
              <X size={18} />
            </button>
          </div>
        )}
  
        {/* =============================================
            PRICE SUMMARY CARDS
            ============================================= */}
  
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <SummaryCard
            icon={Package}
            title="Wholesale Prices"
            value={
              loading || errors.wholesale
                ? "—"
                : String(
                    wholesalePrices.length
                  ).padStart(2, "0")
            }
            description="Product and flavour selling prices"
            tone="blue"
          />
  
          <SummaryCard
            icon={Store}
            title="Retail Prices"
            value={
              loading || errors.retail
                ? "—"
                : String(
                    retailPrices.length
                  ).padStart(2, "0")
            }
            description="Packaged product prices across outlets"
            tone="green"
          />
  
          <SummaryCard
            icon={IceCreamCone}
            title="Serving Options"
            value={
              loading || errors.serving
                ? "—"
                : String(
                    servingPrices.length
                  ).padStart(2, "0")
            }
            description="Cone and waffle cup selling prices"
            tone="navy"
          />
  
          <SummaryCard
            icon={History}
            title="Price History"
            value={
              loading || errors.history
                ? "—"
                : String(
                    priceHistory.length
                  ).padStart(2, "0")
            }
            description="Retrieved recent price change records"
            tone="amber"
          />
        </div>
  
        {/* =============================================
            MAIN PRICE MANAGEMENT CARD
            ============================================= */}
  
        <section className={cardClass}>
  
          {/* PRICE MANAGEMENT TABS */}
  
          <div className="border-b border-[#E5EAF5] p-3 sm:p-4">
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {TABS.map(
                ({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => changeTab(id)}
                    disabled={saving}
                    className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold transition ${
                      activeTab === id
                        ? "bg-[#3654FF] text-white shadow-sm"
                        : "bg-[#F5F7FC] text-[#71809C] hover:bg-[#EDF1FF] hover:text-[#3654FF]"
                    }`}
                  >
                    <Icon size={18} />
  
                    {label}
                  </button>
                )
              )}
            </div>
          </div>
  
          {/* CURRENT SECTION */}
  
          <div className="p-5 sm:p-6">
  
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-xl font-extrabold">
                  {activeTab === "wholesale" && (
                    <Package
                      size={23}
                      className="text-[#3654FF]"
                    />
                  )}
  
                  {activeTab === "retail" && (
                    <Store
                      size={23}
                      className="text-[#3654FF]"
                    />
                  )}
  
                  {activeTab === "serving" && (
                    <IceCreamCone
                      size={23}
                      className="text-[#3654FF]"
                    />
                  )}
  
                  {activeTab === "history" && (
                    <History
                      size={23}
                      className="text-[#3654FF]"
                    />
                  )}
  
                  {
                    TABS.find(
                      (tab) => tab.id === activeTab
                    )?.label
                  }
                </h3>
  
                <p className="mt-2 text-sm leading-6 text-[#71809C]">
                  {activeTab === "wholesale"
                    ? "Manage the actual flavour-specific prices used by the wholesale website and Sales Manager billing system."
                    : activeTab === "retail"
                      ? "Manage existing packaged product selling prices for each retail outlet."
                      : activeTab === "serving"
                        ? "Manage the selling prices of cones and waffle cups used by Outlet Managers."
                        : "Review previous and updated selling prices and the administrators responsible for each change."}
                </p>
              </div>
  
              <span className="rounded-xl bg-[#EDF1FF] px-4 py-2 text-xs font-bold text-[#3654FF]">
                {errors[activeTab]
                  ? "Unavailable"
                  : `${currentTabCount} Records`}
              </span>
            </div>
  
            {/* =========================================
                SEARCH AND FILTERS
                ========================================= */}
  
            <div className="mb-5 flex flex-wrap gap-3">
              <div className="relative min-w-[220px] flex-1">
                <Search
                  size={18}
                  className="absolute left-4 top-3.5 text-[#71809C]"
                />
  
                <input
                  type="search"
                  value={search}
                  onChange={(event) =>
                    setSearch(event.target.value)
                  }
                  placeholder={
                    activeTab === "history"
                      ? "Search product or administrator..."
                      : activeTab === "serving"
                        ? "Search cone or waffle cup..."
                        : "Search product, size or flavour..."
                  }
                  className={`${inputClass} pl-11`}
                />
              </div>
  
              {(activeTab === "wholesale" ||
                activeTab === "retail") && (
                <select
                  value={flavourFilter}
                  onChange={(event) =>
                    setFlavourFilter(
                      event.target.value
                    )
                  }
                  className={`${inputClass} sm:w-44`}
                  aria-label="Filter by flavour"
                >
                  <option value="ALL">
                    All Flavours
                  </option>
  
                  {availableFlavours.map(
                    (flavour) => (
                      <option
                        key={flavour}
                        value={flavour}
                      >
                        {flavour}
                      </option>
                    )
                  )}
                </select>
              )}
  
              {activeTab === "retail" && (
                <select
                  value={outletFilter}
                  onChange={(event) =>
                    setOutletFilter(
                      event.target.value
                    )
                  }
                  className={`${inputClass} sm:w-44`}
                  aria-label="Filter by outlet"
                >
                  <option value="ALL">
                    All Outlets
                  </option>
  
                  {outlets.map((outlet) => (
                    <option
                      key={outlet.id}
                      value={outlet.id}
                    >
                      {outlet.name}
                    </option>
                  ))}
                </select>
              )}
  
              {activeTab === "history" && (
                <>
                  <select
                    value={historyType}
                    onChange={(event) =>
                      setHistoryType(
                        event.target.value
                      )
                    }
                    className={`${inputClass} sm:w-48`}
                    aria-label="Filter price history type"
                  >
                    <option value="ALL">
                      All Price Types
                    </option>
  
                    <option value="wholesale">
                      Wholesale
                    </option>
  
                    <option value="retail">
                      Retail Products
                    </option>
  
                    <option value="serving">
                      Cones & Waffle Cups
                    </option>
                  </select>
  
                  <input
                    type="date"
                    value={historyDate}
                    onChange={(event) =>
                      setHistoryDate(
                        event.target.value
                      )
                    }
                    aria-label="Filter history by date"
                    className={`${inputClass} sm:w-44`}
                  />
                </>
              )}
  
              {(search ||
                flavourFilter !== "ALL" ||
                outletFilter !== "ALL" ||
                historyType !== "ALL" ||
                historyDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setFlavourFilter("ALL");
                    setOutletFilter("ALL");
                    setHistoryType("ALL");
                    setHistoryDate("");
                  }}
                  className={secondaryButton}
                >
                  <X size={15} />
  
                  Clear Filters
                </button>
              )}
            </div>
  
            {/* =========================================
                CURRENT SECTION ERROR
                ========================================= */}
  
            {errors[activeTab] ? (
              <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
                <p className="font-bold">
                  Current price information is unavailable.
                </p>
  
                <p className="mt-2">
                  {errors[activeTab]}
                </p>
  
                <button
                  type="button"
                  onClick={() => loadPrices()}
                  disabled={refreshing || saving}
                  className={`${primaryButton} mt-4`}
                >
                  <RefreshCw
                    size={16}
                    className={
                      refreshing
                        ? "animate-spin"
                        : ""
                    }
                  />
  
                  Retry
                </button>
              </div>
            ) : (
              <>
  
                {/* =====================================
                    WHOLESALE PRICE TABLE
                    ===================================== */}
  
                {activeTab === "wholesale" && (
                  <div className="overflow-x-auto rounded-xl border border-[#E5EAF5]">
                    <table className="w-full min-w-[850px] text-left text-sm">
                      <thead className="bg-[#EDF1FF]">
                        <tr className="text-xs font-bold text-[#50658E]">
                          <th className="px-4 py-4">
                            Product
                          </th>
  
                          <th className="px-4 py-4">
                            Size
                          </th>
  
                          <th className="px-4 py-4">
                            Flavour
                          </th>
  
                          <th className="px-4 py-4">
                            Wholesale Price
                          </th>
  
                          <th className="px-4 py-4">
                            Last Updated
                          </th>
  
                          <th className="px-4 py-4">
                            Action
                          </th>
                        </tr>
                      </thead>
  
                      <tbody className="divide-y divide-[#E5EAF5]">
                        {filteredWholesale.map(
                          (row) => (
                            <tr
                              key={row.key}
                              className="transition hover:bg-[#F8F9FF]"
                            >
                              <td className="px-4 py-4">
                                <p className="font-bold text-[#17265B]">
                                  {row.productName}
                                </p>
  
                                <p className="mt-1 text-xs text-[#71809C]">
                                  {row.productId}
                                </p>
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4">
                                {row.size || "—"}
                              </td>
  
                              <td className="px-4 py-4">
                                <span className="font-medium">
                                  {row.flavour || "—"}
                                </span>
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4 text-base font-extrabold text-[#3654FF]">
                                {formatPrice(
                                  row.currentPrice
                                )}
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4 text-xs text-[#71809C]">
                                {formatDateTime(
                                  row.updatedAt
                                )}
                              </td>
  
                              <td className="px-4 py-4">
                                <EditPriceButton
                                  record={row}
                                  onEdit={
                                    openPriceEditor
                                  }
                                  disabled={
                                    editDisabled
                                  }
                                />
                              </td>
                            </tr>
                          )
                        )}
  
                        {filteredWholesale.length ===
                          0 && (
                          <EmptyTable
                            columns={6}
                            loading={loading}
                            message="No matching wholesale prices found."
                          />
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
  
                {/* =====================================
                    PACKAGED RETAIL PRICE TABLE
                    ===================================== */}
  
                {activeTab === "retail" && (
                  <div className="overflow-x-auto rounded-xl border border-[#E5EAF5]">
                    <table className="w-full min-w-[1150px] text-left text-sm">
                      <thead className="bg-[#EDF1FF]">
                        <tr className="text-xs font-bold text-[#50658E]">
                          <th className="px-4 py-4">
                            Outlet
                          </th>
  
                          <th className="px-4 py-4">
                            Product
                          </th>
  
                          <th className="px-4 py-4">
                            Size
                          </th>
  
                          <th className="px-4 py-4">
                            Flavour
                          </th>
  
                          <th className="px-4 py-4">
                            Wholesale Price
                          </th>
  
                          <th className="px-4 py-4">
                            Retail Price
                          </th>
  
                          <th className="px-4 py-4">
                            Price Difference
                          </th>
  
                          <th className="px-4 py-4">
                            Action
                          </th>
                        </tr>
                      </thead>
  
                      <tbody className="divide-y divide-[#E5EAF5]">
                        {filteredRetail.map((row) => {
                          const wholesale =
                            matchingWholesalePrice(row);
  
                          const difference =
                            wholesale !== null &&
                            row.currentPrice !== null
                              ? Math.round(
                                  (
                                    row.currentPrice -
                                    wholesale
                                  ) * 100
                                ) / 100
                              : null;
  
                          return (
                            <tr
                              key={row.key}
                              className="transition hover:bg-[#F8F9FF]"
                            >
                              <td className="whitespace-nowrap px-4 py-4">
                                <span className="inline-flex items-center gap-2 font-semibold">
                                  <Store
                                    size={16}
                                    className="text-[#3654FF]"
                                  />
  
                                  {row.outletName}
                                </span>
                              </td>
  
                              <td className="px-4 py-4">
                                <p className="font-bold">
                                  {row.productName}
                                </p>
  
                                <p className="mt-1 text-xs text-[#71809C]">
                                  {row.productId}
                                </p>
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4">
                                {row.size || "—"}
                              </td>
  
                              <td className="px-4 py-4">
                                {row.flavour || "—"}
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4 font-semibold text-[#71809C]">
                                {wholesale === null
                                  ? "—"
                                  : formatPrice(
                                      wholesale
                                    )}
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4 text-base font-extrabold text-emerald-700">
                                {formatPrice(
                                  row.currentPrice
                                )}
                              </td>
  
                              <td className="px-4 py-4">
                                <DifferenceDisplay
                                  difference={
                                    difference
                                  }
                                />
  
                                {difference !== null &&
                                  difference < 0 && (
                                    <p className="mt-1 text-[11px] font-semibold text-red-500">
                                      Below wholesale price
                                    </p>
                                  )}
                              </td>
  
                              <td className="px-4 py-4">
                                <EditPriceButton
                                  record={row}
                                  onEdit={
                                    openPriceEditor
                                  }
                                  disabled={
                                    editDisabled
                                  }
                                />
                              </td>
                            </tr>
                          );
                        })}
  
                        {filteredRetail.length ===
                          0 && (
                          <EmptyTable
                            columns={8}
                            loading={loading}
                            message="No matching retail prices found."
                          />
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
  
                {/* =====================================
                    CONE AND WAFFLE CUP PRICE TABLE
                    ===================================== */}
  
                {activeTab === "serving" && (
                  <div className="overflow-x-auto rounded-xl border border-[#E5EAF5]">
                    <table className="w-full min-w-[1000px] text-left text-sm">
                      <thead className="bg-[#EDF1FF]">
                        <tr className="text-xs font-bold text-[#50658E]">
                          <th className="px-4 py-4">
                            Serving Option
                          </th>
  
                          <th className="px-4 py-4">
                            Type
                          </th>
  
                          <th className="px-4 py-4">
                            Flavour Mode
                          </th>
  
                          <th className="px-4 py-4">
                            Scoops
                          </th>
  
                          <th className="px-4 py-4">
                            Retail Price
                          </th>
  
                          <th className="px-4 py-4">
                            Status
                          </th>
  
                          <th className="px-4 py-4">
                            Action
                          </th>
                        </tr>
                      </thead>
  
                      <tbody className="divide-y divide-[#E5EAF5]">
                        {filteredServing.map(
                          (row) => (
                            <tr
                              key={row.key}
                              className="transition hover:bg-[#F8F9FF]"
                            >
                              <td className="px-4 py-4">
                                <div className="flex items-center gap-3">
                                  <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">
                                    <IceCreamCone
                                      size={20}
                                    />
                                  </div>
  
                                  <div>
                                    <p className="font-bold">
                                      {row.productName}
                                    </p>
  
                                    <p className="mt-1 text-xs text-[#71809C]">
                                      {row.code || "—"}
                                    </p>
                                  </div>
                                </div>
                              </td>
  
                              <td className="px-4 py-4">
                                {row.cornType
                                  ? row.cornType
                                      .replaceAll("_", " ")
                                  : "—"}
                              </td>
  
                              <td className="px-4 py-4">
                                {flavourModeLabel(
                                  row.flavourMode
                                )}
                              </td>
  
                              <td className="px-4 py-4 font-bold">
                                {row.scoopCount ?? "—"}
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4 text-base font-extrabold text-emerald-700">
                                {formatPrice(
                                  row.currentPrice
                                )}
                              </td>
  
                              <td className="px-4 py-4">
                                <ActiveStatus
                                  active={row.active}
                                />
                              </td>
  
                              <td className="px-4 py-4">
                                <EditPriceButton
                                  record={row}
                                  onEdit={
                                    openPriceEditor
                                  }
                                  disabled={
                                    editDisabled
                                  }
                                />
                              </td>
                            </tr>
                          )
                        )}
  
                        {filteredServing.length ===
                          0 && (
                          <EmptyTable
                            columns={7}
                            loading={loading}
                            message="No matching serving options found."
                          />
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
  
                {/* =====================================
                    PRICE CHANGE HISTORY
                    ===================================== */}
  
                {activeTab === "history" && (
                  <div className="overflow-x-auto rounded-xl border border-[#E5EAF5]">
                    <table className="w-full min-w-[1150px] text-left text-sm">
                      <thead className="bg-[#EDF1FF]">
                        <tr className="text-xs font-bold text-[#50658E]">
                          <th className="px-4 py-4">
                            History ID
                          </th>
  
                          <th className="px-4 py-4">
                            Product
                          </th>
  
                          <th className="px-4 py-4">
                            Price Type
                          </th>
  
                          <th className="px-4 py-4">
                            Previous Price
                          </th>
  
                          <th className="px-4 py-4">
                            New Price
                          </th>
  
                          <th className="px-4 py-4">
                            Difference
                          </th>
  
                          <th className="px-4 py-4">
                            Updated By
                          </th>
  
                          <th className="px-4 py-4">
                            Date & Time
                          </th>
                        </tr>
                      </thead>
  
                      <tbody className="divide-y divide-[#E5EAF5]">
                        {filteredHistory.map(
                          (row) => (
                            <tr
                              key={row.key}
                              className="transition hover:bg-[#F8F9FF]"
                            >
                              <td className="px-4 py-4 font-bold text-[#3654FF]">
                                {row.historyId != null
                                  ? `#${row.historyId}`
                                  : "—"}
                              </td>
  
                              <td className="px-4 py-4">
                                <p className="font-bold">
                                  {row.productName}
                                </p>
  
                                {(row.size ||
                                  row.flavour) && (
                                  <p className="mt-1 text-xs text-[#71809C]">
                                    {[
                                      row.size,
                                      row.flavour,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                )}
  
                                {row.outletId !==
                                  null && (
                                  <p className="mt-1 text-xs text-[#3654FF]">
                                    Outlet {row.outletId}
                                  </p>
                                )}
                              </td>
  
                              <td className="px-4 py-4">
                                <CategoryLabel
                                  category={
                                    row.category
                                  }
                                />
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4 font-semibold text-[#71809C]">
                                {formatPrice(
                                  row.oldPrice
                                )}
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4 font-extrabold text-[#17265B]">
                                {formatPrice(
                                  row.newPrice
                                )}
                              </td>
  
                              <td className="px-4 py-4">
                                <DifferenceDisplay
                                  difference={
                                    row.difference
                                  }
                                />
                              </td>
  
                              <td className="px-4 py-4 font-semibold">
                                {row.changedBy}
                              </td>
  
                              <td className="whitespace-nowrap px-4 py-4 text-xs text-[#71809C]">
                                {formatDateTime(
                                  row.changedAt
                                )}
                              </td>
                            </tr>
                          )
                        )}
  
                        {filteredHistory.length ===
                          0 && (
                          <EmptyTable
                            columns={8}
                            loading={loading}
                            message="No price change history matches your filters."
                          />
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
  
                {/* TABLE FOOTER */}
  
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[#71809C]">
                    Showing {currentTabCount} of{" "}
                    {totalTabCount} records
                  </p>
  
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#3654FF]">
                    <ShieldCheck size={15} />
  
                    Database Price Management
                  </span>
                </div>
              </>
            )}
          </div>
        </section>
  
        {/* =============================================
            PRICE MANAGEMENT INFORMATION
            ============================================= */}
  
        <div className="grid gap-4 lg:grid-cols-3">
          <div className={`${cardClass} p-5`}>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">
              <Package size={21} />
            </div>
  
            <h4 className="font-bold">
              Wholesale Catalogue
            </h4>
  
            <p className="mt-2 text-sm leading-6 text-[#71809C]">
              Wholesale prices are maintained separately
              for each product and flavour. New wholesale
              orders and Sales Manager bills retrieve
              these selling prices from the backend.
            </p>
          </div>
  
          <div className={`${cardClass} p-5`}>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Wallet size={21} />
            </div>
  
            <h4 className="font-bold">
              Independent Retail Prices
            </h4>
  
            <p className="mt-2 text-sm leading-6 text-[#71809C]">
              Retail prices are maintained independently
              for packaged products and serving options.
              Changing a wholesale price does not
              automatically change a retail price.
            </p>
          </div>
  
          <div className={`${cardClass} p-5`}>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <History size={21} />
            </div>
  
            <h4 className="font-bold">
              Price Change Traceability
            </h4>
  
            <p className="mt-2 text-sm leading-6 text-[#71809C]">
              Price history records allow administrators
              to review previous and updated prices,
              update dates and responsible users.
              Historical invoice prices remain separate.
            </p>
          </div>
        </div>
  
        {/* =============================================
            PAGE FOOTER
            ============================================= */}
  
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] pt-5">
          <p className="text-xs leading-5 text-[#71809C]">
            Selling prices are managed independently
            of production batches and inventory quantities.
          </p>
  
          <span className="text-xs font-semibold text-[#3654FF]">
            Seventeen Ice Cream Factory
          </span>
        </div>
  
        {/* =============================================
            PRICE EDIT MODAL
            ============================================= */}
  
        {editingRecord && (
          <PriceEditModal
            record={editingRecord}
            newPrice={newPrice}
            setNewPrice={(value) => {
              setNewPrice(value);
  
              setEditError("");
            }}
            onClose={closePriceEditor}
            onSave={savePrice}
            saving={saving}
            error={editError}
            stalePrice={stalePrice}
          />
        )}
      </section>
    );
  }
  