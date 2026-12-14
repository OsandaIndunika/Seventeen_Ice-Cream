import {
    useMemo,
    useState,
  } from "react";
  
  import {
    Search,
    RefreshCw,
    Loader2,
    Image as ImageIcon,
    Pencil,
    Trash2,
    Eye,
    EyeOff,
    ArrowUpDown,
    CalendarDays,
    ClipboardList,
    AlertCircle,
    Check,
    X,
    Plus,
  } from "lucide-react";
  
  import BannerPreview, {
    getBannerStatus,
    getBannerStatusClass,
  } from "./BannerPreview";
  
  import {
    formatBannerDateRange,
  } from "../services/publicBannerApi";
  
  // =========================================================
  // COMPONENT STYLES
  // =========================================================
  
  const cardClass =
    "rounded-[22px] border border-[#E5EAF5] " +
    "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  const inputClass =
    "rounded-xl border border-[#E5EAF5] bg-white " +
    "px-3 py-2.5 text-xs text-[#17265B] outline-none " +
    "focus:border-[#3654FF] focus:ring-2 " +
    "focus:ring-[#3654FF]/10 disabled:opacity-50";
  
  const actionButton =
    "inline-flex items-center justify-center gap-1.5 " +
    "rounded-lg border border-[#E5EAF5] bg-white " +
    "px-3 py-2 text-[11px] font-bold text-[#17265B] " +
    "transition hover:bg-[#EDF1FF] " +
    "disabled:cursor-not-allowed disabled:opacity-50";
  
  const STATUS_OPTIONS = [
  
    {
      value: "ALL",
      label: "All Statuses",
    },
  
    {
      value: "ACTIVE",
      label: "Active",
    },
  
    {
      value: "SCHEDULED",
      label: "Scheduled",
    },
  
    {
      value: "INACTIVE",
      label: "Inactive",
    },
  
    {
      value: "EXPIRED",
      label: "Expired",
    },
  ];
  
  // =========================================================
  // FORMAT DATE AND TIME
  // =========================================================
  
  function formatDateTime(value) {
  
    if (!value) {
      return "—";
    }
  
    const date =
      new Date(value);
  
    if (
      !Number.isFinite(date.getTime())
    ) {
  
      return "—";
    }
  
    return new Intl.DateTimeFormat(
      "en-GB",
      {
  
        timeZone: "Asia/Colombo",
  
        day: "2-digit",
  
        month: "short",
  
        year: "numeric",
  
        hour: "2-digit",
  
        minute: "2-digit",
      }
    ).format(date);
  }
  
  // =========================================================
  // STATUS BADGE
  // =========================================================
  
  function StatusBadge({ status }) {
  
    return (
  
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-bold ${getBannerStatusClass(
          status
        )}`}
      >
  
        {status}
  
      </span>
    );
  }
  
  // =========================================================
  // DISPLAY ORDER EDITOR
  //
  // Each banner has its own order input.
  //
  // The editor is remounted when the saved database
  // display order changes.
  // =========================================================
  
  function DisplayOrderEditor({
  
    banner,
  
    disabled,
  
    onSave,
  
  }) {
  
    const [value, setValue] =
      useState(
        String(banner.displayOrder ?? 0)
      );
  
    const [saving, setSaving] =
      useState(false);
  
    const [error, setError] =
      useState("");
  
    const originalOrder =
      banner.displayOrder;
  
    const numericOrder =
      Number(value);
  
    const validOrder =
      /^\d+$/.test(value.trim()) &&
      Number.isInteger(numericOrder) &&
      numericOrder >= 0 &&
      numericOrder <= 2147483647;
  
    const changed =
      validOrder &&
      numericOrder !== originalOrder;
  
    async function saveOrder() {
  
      if (
        disabled ||
        saving ||
        !changed
      ) {
  
        return;
      }
  
      setSaving(true);
      setError("");
  
      try {
  
        if (
          typeof onSave !== "function"
        ) {
  
          throw new Error(
            "Display order handler is unavailable."
          );
        }
  
        const success =
          await onSave(
            banner,
            numericOrder
          );
  
        if (success !== true) {
  
          setError(
            "Display order was not confirmed."
          );
        }
  
      } catch (err) {
  
        setError(
          err?.message ||
          "Unable to update display order."
        );
  
      } finally {
  
        setSaving(false);
      }
    }
  
    return (
  
      <div className="min-w-[125px]">
  
        <div className="flex items-center gap-1.5">
  
          <input
  
            aria-label={`Display order for ${banner.title}`}
  
            type="number"
  
            min="0"
  
            max="2147483647"
  
            step="1"
  
            value={value}
  
            disabled={disabled || saving}
  
            onChange={(event) => {
  
              setValue(event.target.value);
  
              setError("");
            }}
  
            className={`${inputClass} w-[76px]`}
  
          />
  
          <button
  
            type="button"
  
            onClick={saveOrder}
  
            disabled={
  
              disabled ||
  
              saving ||
  
              !validOrder ||
  
              !changed
  
            }
  
            title="Save display order"
  
            aria-label={`Save display order for ${banner.title}`}
  
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#3654FF] text-white transition hover:bg-[#2845E5] disabled:cursor-not-allowed disabled:opacity-40"
  
          >
  
            {saving ? (
  
              <Loader2
                size={15}
                className="animate-spin"
              />
  
            ) : (
  
              <Check size={16} />
  
            )}
  
          </button>
  
        </div>
  
        {!validOrder && (
  
          <p className="mt-1 text-[10px] text-red-600">
  
            Enter a valid non-negative integer.
  
          </p>
  
        )}
  
        {error && (
  
          <p className="mt-1 text-[10px] text-red-600">
  
            {error}
  
          </p>
  
        )}
  
      </div>
    );
  }
  
  // =========================================================
  // MAIN MANAGEMENT TABLE
  //
  // Props:
  //
  // banners:
  //   All nonremoved banner records.
  //
  // loading:
  //   Initial list loading.
  //
  // refreshing:
  //   Background/manual refresh state.
  //
  // disabled:
  //   Disable mutation controls.
  //
  // busyBannerId:
  //   Banner currently undergoing an update.
  //
  // onRefresh():
  //   Reload banner information.
  //
  // onAdd():
  //   Open new banner form.
  //
  // onEdit(banner):
  //   Open selected banner in edit form.
  //
  // onToggleStatus(banner, active):
  //   Enable or disable selected banner.
  //
  // onUpdateOrder(banner, order):
  //   Update selected banner order.
  //
  // onRemove(banner):
  //   Soft-remove selected banner.
  //
  // Mutation handlers should return true on success.
  // =========================================================
  
  export default function BannerManagementTable({
  
    banners = [],
  
    loading = false,
  
    refreshing = false,
  
    disabled = false,
  
    busyBannerId = null,
  
    onRefresh,
  
    onAdd,
  
    onEdit,
  
    onToggleStatus,
  
    onUpdateOrder,
  
    onRemove,
  
  }) {
  
    // =======================================================
    // SEARCH AND FILTER STATE
    // =======================================================
  
    const [search, setSearch] =
      useState("");
  
    const [statusFilter, setStatusFilter] =
      useState("ALL");
  
    const [previewId, setPreviewId] =
      useState(null);
  
    const [confirmAction, setConfirmAction] =
      useState(null);
  
    const [confirming, setConfirming] =
      useState(false);
  
    // =======================================================
    // NORMALIZE BANNER LIST
    // =======================================================
  
    const sourceBanners =
      Array.isArray(banners)
        ? banners
        : [];
  
    // =======================================================
    // FILTER BANNERS
    // =======================================================
  
    const filteredBanners =
      useMemo(() => {
  
        const keyword =
          search.trim().toLowerCase();
  
        return sourceBanners.filter((banner) => {
  
          const status =
            getBannerStatus(banner);
  
          if (status === "REMOVED") {
  
            return false;
          }
  
          if (
            statusFilter !== "ALL" &&
            status !== statusFilter
          ) {
  
            return false;
          }
  
          if (!keyword) {
  
            return true;
          }
  
          const searchableText = [
  
            banner.id,
  
            banner.title,
  
            banner.description,
  
            banner.altText,
  
            banner.buttonText,
  
            banner.buttonLink,
  
            banner.createdByName,
  
            banner.updatedByName,
  
            status,
  
          ]
            .filter(
              (value) =>
                value !== null &&
                value !== undefined
            )
            .join(" ")
            .toLowerCase();
  
          return searchableText.includes(
            keyword
          );
        });
  
      }, [
  
        sourceBanners,
  
        search,
  
        statusFilter,
      ]);
  
    // =======================================================
    // SELECTED PREVIEW RECORD
    // =======================================================
  
    const previewBanner =
      sourceBanners.find(
        (banner) =>
          String(banner.id) ===
          String(previewId)
      ) || null;
  
    const actionBanner =
      confirmAction
  
        ? sourceBanners.find(
            (banner) =>
              String(banner.id) ===
              String(confirmAction.bannerId)
          ) || null
  
        : null;
  
    // =======================================================
    // OPEN CONFIRMATION
    // =======================================================
  
    function requestConfirmation(
      type,
      banner
    ) {
  
      if (
        disabled ||
        confirming
      ) {
  
        return;
      }
  
      setConfirmAction({
  
        type,
  
        bannerId:
          banner.id,
  
        active:
          type === "TOGGLE"
  
            ? banner.active !== true
  
            : null,
      });
    }
  
    // =======================================================
    // CONFIRM ACTIVATION, DEACTIVATION OR REMOVAL
    // =======================================================
  
    async function handleConfirm() {
  
      if (
        !confirmAction ||
        !actionBanner ||
        disabled ||
        confirming
      ) {
  
        return;
      }
  
      setConfirming(true);
  
      try {
  
        let success = false;
  
        if (
          confirmAction.type === "REMOVE"
        ) {
  
          success =
            await onRemove?.(
              actionBanner
            );
  
          if (
            success === true &&
            String(previewId) ===
            String(actionBanner.id)
          ) {
  
            setPreviewId(null);
          }
  
        } else if (
          confirmAction.type === "TOGGLE"
        ) {
  
          success =
            await onToggleStatus?.(
  
              actionBanner,
  
              confirmAction.active
            );
        }
  
        if (success === true) {
  
          setConfirmAction(null);
        }
  
      } catch {
  
        // The parent displays the API error.
  
      } finally {
  
        setConfirming(false);
      }
    }
  
    // =======================================================
    // MAIN RENDER
    // =======================================================
  
    return (
  
      <div className="space-y-5">
  
        <section className={cardClass}>
  
          {/* ===============================================
              MANAGEMENT TABLE HEADER
              =============================================== */}
  
          <div className="border-b border-[#E5EAF5] p-5 sm:p-6">
  
            <div className="flex flex-wrap items-start justify-between gap-4">
  
              <div className="flex items-start gap-3">
  
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">
  
                  <ClipboardList size={22} />
  
                </div>
  
                <div>
  
                  <h3 className="text-lg font-extrabold text-[#17265B]">
  
                    Registered Offer Banners
  
                  </h3>
  
                  <p className="mt-1 text-xs leading-5 text-[#71809C]">
  
                    Manage seasonal offers, publication periods and homepage display order.
  
                  </p>
  
                </div>
  
              </div>
  
              <div className="flex flex-wrap gap-2">
  
                <button
  
                  type="button"
  
                  onClick={() => onRefresh?.()}
  
                  disabled={
                    refreshing ||
                    confirming ||
                    busyBannerId !== null
                  }
  
                  className={actionButton}
  
                >
  
                  <RefreshCw
  
                    size={15}
  
                    className={
                      refreshing
                        ? "animate-spin"
                        : ""
                    }
  
                  />
  
                  Refresh
  
                </button>
  
                <button
  
                  type="button"
  
                  onClick={onAdd}
  
                  disabled={disabled}
  
                  className="inline-flex items-center gap-2 rounded-lg bg-[#3654FF] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#2845E5] disabled:opacity-50"
  
                >
  
                  <Plus size={16} />
  
                  Add Banner
  
                </button>
  
              </div>
  
            </div>
  
            {/* SEARCH AND FILTERS */}
  
            <div className="mt-5 flex flex-wrap gap-3">
  
              <div className="relative min-w-[200px] flex-1">
  
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#71809C]"
                />
  
                <input
  
                  type="search"
  
                  value={search}
  
                  onChange={(event) =>
                    setSearch(
                      event.target.value
                    )
                  }
  
                  placeholder="Search banners, titles or descriptions..."
  
                  className={`${inputClass} w-full pl-10`}
  
                />
  
              </div>
  
              <select
  
                aria-label="Filter banners by publication status"
  
                value={statusFilter}
  
                onChange={(event) =>
                  setStatusFilter(
                    event.target.value
                  )
                }
  
                className={inputClass}
  
              >
  
                {STATUS_OPTIONS.map(
                  (option) => (
  
                    <option
  
                      key={option.value}
  
                      value={option.value}
  
                    >
  
                      {option.label}
  
                    </option>
  
                  )
                )}
  
              </select>
  
            </div>
  
          </div>
  
          {/* ===============================================
              TABLE CONTENT
              =============================================== */}
  
          {loading ? (
  
            <div className="flex flex-col items-center justify-center gap-3 p-12">
  
              <Loader2
  
                size={30}
  
                className="animate-spin text-[#3654FF]"
  
              />
  
              <p className="text-sm font-medium text-[#71809C]">
  
                Loading offer banners...
  
              </p>
  
            </div>
  
          ) : filteredBanners.length === 0 ? (
  
            <div className="flex flex-col items-center justify-center gap-3 p-12 text-center">
  
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#EDF1FF] text-[#3654FF]">
  
                <ImageIcon size={30} />
  
              </div>
  
              <h4 className="text-base font-extrabold text-[#17265B]">
  
                No Banners Found
  
              </h4>
  
              <p className="max-w-md text-xs leading-5 text-[#71809C]">
  
                {sourceBanners.length === 0
  
                  ? "There are no registered promotional banners in the available list."
  
                  : "No registered banners match the selected filters."}
  
              </p>
  
              {sourceBanners.length > 0 && (
  
                <button
  
                  type="button"
  
                  onClick={() => {
  
                    setSearch("");
  
                    setStatusFilter("ALL");
                  }}
  
                  className={actionButton}
  
                >
  
                  Clear Filters
  
                </button>
  
              )}
  
            </div>
  
          ) : (
  
            <div className="overflow-x-auto">
  
              <table className="w-full min-w-[1150px] text-left">
  
                <thead className="bg-[#F8FAFF] text-[11px] font-bold uppercase tracking-wide text-[#71809C]">
  
                  <tr>
  
                    <th className="px-5 py-4">
                      Banner Information
                    </th>
  
                    <th className="px-4 py-4">
                      Promotional Period
                    </th>
  
                    <th className="px-4 py-4">
                      Status
                    </th>
  
                    <th className="px-4 py-4">
                      Enabled
                    </th>
  
                    <th className="px-4 py-4">
  
                      <div className="flex items-center gap-2">
  
                        <ArrowUpDown size={14} />
  
                        Display Order
  
                      </div>
  
                    </th>
  
                    <th className="px-4 py-4">
                      Last Updated
                    </th>
  
                    <th className="px-5 py-4">
                      Actions
                    </th>
  
                  </tr>
  
                </thead>
  
                <tbody className="divide-y divide-[#E5EAF5]">
  
                  {filteredBanners.map((banner) => {
  
                    const status =
                      getBannerStatus(banner);
  
                    const enabled =
                      banner.active === true;
  
                    const rowBusy =
                      busyBannerId !== null &&
                      String(busyBannerId) ===
                      String(banner.id);
  
                    const rowDisabled =
                      disabled ||
                      confirming ||
                      busyBannerId !== null;
  
                    const dateRange =
                      formatBannerDateRange(banner);
  
                    return (
  
                      <tr
  
                        key={banner.id}
  
                        className="align-top transition hover:bg-[#FAFBFF]"
  
                      >
  
                        {/* BANNER INFORMATION */}
  
                        <td className="max-w-[280px] px-5 py-5">
  
                          <div className="flex items-start gap-3">
  
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FF] text-[#3654FF]">
  
                              <ImageIcon size={18} />
  
                            </div>
  
                            <div className="min-w-0">
  
                              <p className="break-words text-sm font-bold text-[#17265B]">
  
                                {banner.title}
  
                              </p>
  
                              <p className="mt-1 text-[10px] font-medium text-[#71809C]">
  
                                Banner #{banner.id}
  
                              </p>
  
                              {banner.description && (
  
                                <p className="mt-2 line-clamp-2 break-words text-xs leading-5 text-[#71809C]">
  
                                  {banner.description}
  
                                </p>
  
                              )}
  
                              {banner.imageOriginalName && (
  
                                <p className="mt-2 break-all text-[10px] text-[#71809C]">
  
                                  {banner.imageOriginalName}
  
                                </p>
  
                              )}
  
                            </div>
  
                          </div>
  
                        </td>
  
                        {/* PROMOTIONAL PERIOD */}
  
                        <td className="px-4 py-5">
  
                          <div className="flex min-w-[120px] items-start gap-2 text-xs leading-5 text-[#17265B]">
  
                            <CalendarDays
  
                              size={15}
  
                              className="mt-0.5 shrink-0 text-[#3654FF]"
  
                            />
  
                            {dateRange || "No date restrictions"}
  
                          </div>
  
                        </td>
  
                        {/* CALCULATED STATUS */}
  
                        <td className="px-4 py-5">
  
                          <StatusBadge status={status} />
  
                        </td>
  
                        {/* ACTIVATION SETTING */}
  
                        <td className="px-4 py-5">
  
                          <span
  
                            className={`text-xs font-bold ${
                              enabled
  
                                ? "text-emerald-600"
  
                                : "text-[#71809C]"
                            }`}
  
                          >
  
                            {enabled ? "Enabled" : "Disabled"}
  
                          </span>
  
                        </td>
  
                        {/* DISPLAY ORDER */}
  
                        <td className="px-4 py-5">
  
                          <DisplayOrderEditor
  
                            key={`${banner.id}-${banner.displayOrder}`}
  
                            banner={banner}
  
                            disabled={rowDisabled}
  
                            onSave={onUpdateOrder}
  
                          />
  
                        </td>
  
                        {/* LAST UPDATED */}
  
                        <td className="px-4 py-5">
  
                          <p className="text-xs font-medium leading-5 text-[#17265B]">
  
                            {formatDateTime(
                              banner.updatedAt
                            )}
  
                          </p>
  
                          <p className="mt-1 text-[11px] text-[#71809C]">
  
                            {banner.updatedByName ||
                              banner.createdByName ||
                              "—"}
  
                          </p>
  
                        </td>
  
                        {/* ROW ACTIONS */}
  
                        <td className="px-5 py-5">
  
                          {rowBusy && (
  
                            <div className="mb-3 flex items-center gap-2 text-xs font-medium text-[#3654FF]">
  
                              <Loader2
  
                                size={14}
  
                                className="animate-spin"
  
                              />
  
                              Updating...
  
                            </div>
  
                          )}
  
                          <div className="grid min-w-[190px] grid-cols-2 gap-2">
  
                            <button
  
                              type="button"
  
                              onClick={() =>
                                setPreviewId(
                                  String(previewId) ===
                                  String(banner.id)
  
                                    ? null
  
                                    : banner.id
                                )
                              }
  
                              className={actionButton}
  
                            >
  
                              <Eye size={14} />
  
                              Preview
  
                            </button>
  
                            <button
  
                              type="button"
  
                              disabled={rowDisabled}
  
                              onClick={() =>
                                onEdit?.(banner)
                              }
  
                              className={actionButton}
  
                            >
  
                              <Pencil size={14} />
  
                              Edit
  
                            </button>
  
                            <button
  
                              type="button"
  
                              disabled={rowDisabled}
  
                              onClick={() =>
                                requestConfirmation(
                                  "TOGGLE",
                                  banner
                                )
                              }
  
                              className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[11px] font-bold transition disabled:opacity-50 ${
                                enabled
  
                                  ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
  
                                  : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              }`}
  
                            >
  
                              {enabled ? (
  
                                <EyeOff size={14} />
  
                              ) : (
  
                                <Eye size={14} />
  
                              )}
  
                              {enabled
  
                                ? "Disable"
  
                                : "Enable"}
  
                            </button>
  
                            <button
  
                              type="button"
  
                              disabled={rowDisabled}
  
                              onClick={() =>
                                requestConfirmation(
                                  "REMOVE",
                                  banner
                                )
                              }
  
                              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-600 transition hover:bg-red-100 disabled:opacity-50"
  
                            >
  
                              <Trash2 size={14} />
  
                              Remove
  
                            </button>
  
                          </div>
  
                        </td>
  
                      </tr>
                    );
                  })}
  
                </tbody>
  
              </table>
  
            </div>
  
          )}
  
          {/* TABLE FOOTER */}
  
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF5] px-5 py-4 text-xs text-[#71809C]">
  
            <p>
  
              Showing {filteredBanners.length} of{" "}
  
              {sourceBanners.length} registered banners.
  
            </p>
  
            <p>
  
              Lower display order values appear first.
  
            </p>
  
          </div>
  
        </section>
  
        {/* ===============================================
            SELECTED BANNER PREVIEW
            =============================================== */}
  
        {previewBanner && (
  
          <section className={`${cardClass} p-5 sm:p-6`}>
  
            <div className="mb-4 flex items-center justify-between gap-3">
  
              <div>
  
                <h3 className="text-base font-extrabold text-[#17265B]">
  
                  Saved Banner Preview
  
                </h3>
  
                <p className="mt-1 text-xs text-[#71809C]">
  
                  Administrator preview of banner #{previewBanner.id}.
  
                </p>
  
              </div>
  
              <button
  
                type="button"
  
                aria-label="Close banner preview"
  
                onClick={() =>
                  setPreviewId(null)
                }
  
                className={actionButton}
  
              >
  
                <X size={15} />
  
                Close
  
              </button>
  
            </div>
  
            <div className="mx-auto max-w-4xl">
  
              <BannerPreview
  
                banner={previewBanner}
  
                showDetails
  
              />
  
            </div>
  
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
  
              <div className="rounded-xl bg-[#F8FAFF] p-4">
  
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#71809C]">
  
                  Created By
  
                </p>
  
                <p className="mt-2 text-xs font-bold text-[#17265B]">
  
                  {previewBanner.createdByName || "—"}
  
                </p>
  
                <p className="mt-1 text-xs text-[#71809C]">
  
                  {formatDateTime(
                    previewBanner.createdAt
                  )}
  
                </p>
  
              </div>
  
              <div className="rounded-xl bg-[#F8FAFF] p-4">
  
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#71809C]">
  
                  Last Updated By
  
                </p>
  
                <p className="mt-2 text-xs font-bold text-[#17265B]">
  
                  {previewBanner.updatedByName || "—"}
  
                </p>
  
                <p className="mt-1 text-xs text-[#71809C]">
  
                  {formatDateTime(
                    previewBanner.updatedAt
                  )}
  
                </p>
  
              </div>
  
            </div>
  
          </section>
  
        )}
  
        {/* ===============================================
            CONFIRMATION PANEL
            =============================================== */}
  
        {confirmAction && actionBanner && (
  
          <section
            role="alert"
            className={`rounded-2xl border p-5 shadow-sm ${
              confirmAction.type === "REMOVE"
  
                ? "border-red-200 bg-red-50"
  
                : "border-amber-200 bg-amber-50"
            }`}
          >
  
            <div className="flex items-start gap-3">
  
              <AlertCircle
  
                size={23}
  
                className={`shrink-0 ${
                  confirmAction.type === "REMOVE"
  
                    ? "text-red-600"
  
                    : "text-amber-600"
                }`}
  
              />
  
              <div className="min-w-0 flex-1">
  
                <h3 className="text-base font-extrabold text-[#17265B]">
  
                  {confirmAction.type === "REMOVE"
  
                    ? "Remove Offer Banner?"
  
                    : confirmAction.active
  
                      ? "Enable Offer Banner?"
  
                      : "Disable Offer Banner?"}
  
                </h3>
  
                <p className="mt-2 break-words text-sm font-bold text-[#17265B]">
  
                  {actionBanner.title}
  
                </p>
  
                <p className="mt-2 text-xs leading-6 text-[#71809C]">
  
                  {confirmAction.type === "REMOVE"
  
                    ? "This banner will be removed from the public homepage and normal management list. Its historical record will remain in the database."
  
                    : confirmAction.active
  
                      ? "This banner will become publicly available only when its promotional period is valid."
  
                      : "This banner will stop being available through the public API. Its image and promotional details will remain saved."}
  
                </p>
  
                <div className="mt-4 flex flex-wrap justify-end gap-2">
  
                  <button
  
                    type="button"
  
                    disabled={confirming}
  
                    onClick={() =>
                      setConfirmAction(null)
                    }
  
                    className={actionButton}
  
                  >
  
                    Cancel
  
                  </button>
  
                  <button
  
                    type="button"
  
                    onClick={handleConfirm}
  
                    disabled={disabled || confirming}
  
                    className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold text-white transition disabled:opacity-50 ${
                      confirmAction.type === "REMOVE"
  
                        ? "bg-red-600 hover:bg-red-700"
  
                        : "bg-[#3654FF] hover:bg-[#2845E5]"
                    }`}
  
                  >
  
                    {confirming ? (
  
                      <Loader2
  
                        size={15}
  
                        className="animate-spin"
  
                      />
  
                    ) : confirmAction.type === "REMOVE" ? (
  
                      <Trash2 size={15} />
  
                    ) : (
  
                      <Check size={15} />
  
                    )}
  
                    {confirming
  
                      ? "Processing..."
  
                      : confirmAction.type === "REMOVE"
  
                        ? "Confirm Removal"
  
                        : "Confirm Status Change"}
  
                  </button>
  
                </div>
  
              </div>
  
            </div>
  
          </section>
  
        )}
  
        {confirmAction && !actionBanner && (
  
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
  
            <p className="text-xs text-amber-800">
  
              The selected banner is no longer available in the current list.
  
            </p>
  
            <button
  
              type="button"
  
              onClick={() =>
                setConfirmAction(null)
              }
  
              className={actionButton}
  
            >
  
              Dismiss
  
            </button>
  
          </div>
  
        )}
  
      </div>
    );
  }