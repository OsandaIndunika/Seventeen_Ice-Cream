import {
    useEffect,
    useState,
  } from "react";
  
  import {
    Image as ImageIcon,
    Loader2,
    AlertCircle,
    CalendarDays,
    ArrowRight,
    Eye,
    EyeOff,
    RefreshCw,
  } from "lucide-react";
  
  import {
    getBannerImageObjectUrl,
  } from "../services/adminBannerApi";
  
  import {
    getFactoryToday,
    getPublicBannerImageUrl,
    formatBannerDateRange,
    isSafeBannerLink,
  } from "../services/publicBannerApi";
  
  // =========================================================
  // BANNER STATUS HELPERS
  // =========================================================
  
  export function getBannerStatus(banner) {
  
    if (!banner) {
      return "INACTIVE";
    }
  
    if (
      banner.removedAt ||
      banner.removed_at ||
      banner.status === "REMOVED"
    ) {
      return "REMOVED";
    }
  
    if (banner.active !== true) {
      return "INACTIVE";
    }
  
    const today = getFactoryToday();
  
    if (
      banner.startDate &&
      banner.endDate &&
      banner.endDate < banner.startDate
    ) {
      return "INVALID";
    }
  
    if (
      banner.startDate &&
      today < banner.startDate
    ) {
      return "SCHEDULED";
    }
  
    if (
      banner.endDate &&
      today > banner.endDate
    ) {
      return "EXPIRED";
    }
  
    return "ACTIVE";
  }
  
  export function getBannerStatusClass(status) {
  
    switch (status) {
  
      case "ACTIVE":
        return "border-emerald-200 bg-emerald-50 text-emerald-700";
  
      case "SCHEDULED":
        return "border-blue-200 bg-blue-50 text-blue-700";
  
      case "EXPIRED":
        return "border-amber-200 bg-amber-50 text-amber-700";
  
      case "REMOVED":
      case "INVALID":
        return "border-red-200 bg-red-50 text-red-700";
  
      default:
        return "border-slate-200 bg-slate-100 text-slate-600";
    }
  }
  
  // =========================================================
  // MAIN BANNER PREVIEW COMPONENT
  //
  // Props:
  //
  // banner:
  //   Banner metadata or current form values.
  //
  // imageFile:
  //   Newly selected local image.
  //
  // publicMode:
  //   Use public image endpoint instead of
  //   authenticated Administrator image endpoint.
  //
  // showDetails:
  //   Display title, description, dates and status.
  //
  // compact:
  //   Smaller preview suitable for management tables.
  //
  // className:
  //   Additional Tailwind classes.
  //
  // No banner creation or modification is performed
  // by this component.
  // =========================================================
  
  export default function BannerPreview({
  
    banner = null,
  
    imageFile = null,
  
    publicMode = false,
  
    showDetails = true,
  
    compact = false,
  
    className = "",
  
  }) {
  
    // =======================================================
    // COMPONENT STATE
    // =======================================================
  
    const [imageUrl, setImageUrl] =
      useState("");
  
    const [loading, setLoading] =
      useState(false);
  
    const [error, setError] =
      useState("");
  
    const [retryCount, setRetryCount] =
      useState(0);
  
    const bannerId =
      banner?.id ?? null;
  
    const updatedAt =
      banner?.updatedAt ?? null;
  
    const suppliedImageUrl =
      banner?.imageUrl ?? "";
  
    const status =
      getBannerStatus(banner);
  
    const dateRange =
      formatBannerDateRange(banner);
  
    const title =
      banner?.title?.trim() ||
      "Offer Banner Preview";
  
    const altText =
      banner?.altText?.trim() ||
      title;
  
    const hasButton =
      Boolean(banner?.buttonText?.trim()) &&
      isSafeBannerLink(banner?.buttonLink);
  
    // =======================================================
    // LOAD LOCAL OR SAVED BANNER IMAGE
    // =======================================================
  
    useEffect(() => {
  
      let disposed = false;
  
      let objectUrl = null;
  
      const controller =
        new AbortController();
  
      setImageUrl("");
      setError("");
      setLoading(false);
  
      async function loadImage() {
  
        try {
  
          // =================================================
          // NEW LOCAL IMAGE SELECTED BY ADMINISTRATOR
          // =================================================
  
          if (imageFile) {
  
            objectUrl =
              URL.createObjectURL(imageFile);
  
            if (!disposed) {
  
              setImageUrl(objectUrl);
            }
  
            return;
          }
  
          // No existing banner and no selected image.
  
          if (!bannerId) {
            return;
          }
  
          // =================================================
          // PUBLIC HOMEPAGE PREVIEW
          //
          // No JWT token is required.
          // =================================================
  
          if (publicMode) {
  
            const url =
              getPublicBannerImageUrl({
  
                id: bannerId,
  
                imageUrl: suppliedImageUrl,
  
                updatedAt,
              });
  
            if (!url) {
  
              throw new Error(
                "Unable to determine the public banner image URL."
              );
            }
  
            if (!disposed) {
  
              setImageUrl(url);
            }
  
            return;
          }
  
          // =================================================
          // PROTECTED ADMIN IMAGE PREVIEW
          //
          // Supports active, inactive, scheduled
          // and expired banners.
          // =================================================
  
          setLoading(true);
  
          const url =
            await getBannerImageObjectUrl(
              bannerId,
              {
                signal: controller.signal,
              }
            );
  
          // A request may finish after the component
          // has already been unmounted.
  
          if (disposed) {
  
            URL.revokeObjectURL(url);
  
            return;
          }
  
          objectUrl = url;
  
          setImageUrl(url);
  
        } catch (err) {
  
          if (
            !disposed &&
            err?.name !== "AbortError"
          ) {
  
            setError(
              err?.message ||
              "Unable to load banner image."
            );
          }
  
        } finally {
  
          if (!disposed) {
  
            setLoading(false);
          }
        }
      }
  
      loadImage();
  
      // =====================================================
      // RELEASE TEMPORARY IMAGE RESOURCES
      // =====================================================
  
      return () => {
  
        disposed = true;
  
        controller.abort();
  
        if (objectUrl) {
  
          URL.revokeObjectURL(objectUrl);
        }
      };
  
    }, [
  
      bannerId,
  
      updatedAt,
  
      suppliedImageUrl,
  
      imageFile,
  
      publicMode,
  
      retryCount,
    ]);
  
    // =======================================================
    // IMAGE LOADING ERROR
    // =======================================================
  
    function handleImageError() {
  
      setError(
        "The banner image could not be displayed."
      );
    }
  
    // =======================================================
    // RETRY IMAGE RETRIEVAL
    // =======================================================
  
    function retryImage() {
  
      setError("");
  
      setRetryCount(
        (previous) => previous + 1
      );
    }
  
    // =======================================================
    // PREVIEW RENDER
    // =======================================================
  
    return (
  
      <div
        className={`overflow-hidden rounded-2xl border border-[#E5EAF5] bg-white ${className}`}
      >
  
        {/* IMAGE PREVIEW */}
  
        <div
          className={`relative flex w-full items-center justify-center overflow-hidden bg-[#EDF1FF] ${
            compact
              ? "aspect-[8/3] min-h-[100px]"
              : "aspect-[8/3] min-h-[160px]"
          }`}
        >
  
          {loading ? (
  
            <div className="flex flex-col items-center gap-3 p-5">
  
              <Loader2
                size={28}
                className="animate-spin text-[#3654FF]"
              />
  
              <p className="text-xs font-medium text-[#71809C]">
                Loading banner image...
              </p>
  
            </div>
  
          ) : error ? (
  
            <div className="flex flex-col items-center gap-2 p-4 text-center">
  
              <AlertCircle
                size={26}
                className="text-red-500"
              />
  
              <p className="max-w-sm text-xs text-red-600">
                {error}
              </p>
  
              <button
                type="button"
                onClick={retryImage}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E5EAF5] bg-white px-3 py-2 text-xs font-semibold text-[#3654FF]"
              >
  
                <RefreshCw size={13} />
  
                Retry Preview
  
              </button>
  
            </div>
  
          ) : imageUrl ? (
  
            <img
  
              key={`${imageUrl}-${retryCount}`}
  
              src={imageUrl}
  
              alt={altText}
  
              onError={handleImageError}
  
              className="h-full w-full object-contain"
  
            />
  
          ) : (
  
            <div className="flex flex-col items-center gap-3 p-5 text-center">
  
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-[#3654FF]">
  
                <ImageIcon size={27} />
  
              </div>
  
              <p className="text-sm font-semibold text-[#17265B]">
                Banner Image Preview
              </p>
  
              {!compact && (
  
                <p className="text-xs text-[#71809C]">
                  Select a promotional image to preview it here.
                </p>
  
              )}
  
            </div>
  
          )}
  
        </div>
  
        {/* BANNER INFORMATION */}
  
        {showDetails && (
  
          <div className={compact ? "p-3" : "p-5"}>
  
            <div className="flex flex-wrap items-start justify-between gap-3">
  
              <div className="min-w-0 flex-1">
  
                <h3
                  className={`break-words font-extrabold text-[#17265B] ${
                    compact ? "text-sm" : "text-lg"
                  }`}
                >
  
                  {title}
  
                </h3>
  
                {banner?.description && (
  
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-[#71809C]">
  
                    {banner.description}
  
                  </p>
  
                )}
  
              </div>
  
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold ${getBannerStatusClass(
                  status
                )}`}
              >
  
                {status === "ACTIVE" ? (
  
                  <Eye size={13} />
  
                ) : (
  
                  <EyeOff size={13} />
  
                )}
  
                {status}
  
              </span>
  
            </div>
  
            {dateRange && (
  
              <div className="mt-3 flex items-center gap-2 text-xs font-medium text-[#71809C]">
  
                <CalendarDays
                  size={15}
                  className="shrink-0 text-[#3654FF]"
                />
  
                {dateRange}
  
              </div>
  
            )}
  
            {hasButton && (
  
              <div className="mt-4">
  
                {/* Preview only. Does not navigate
                    away from Admin Dashboard. */}
  
                <span className="inline-flex items-center gap-2 rounded-xl bg-[#3654FF] px-4 py-2.5 text-xs font-bold text-white">
  
                  {banner.buttonText}
  
                  <ArrowRight size={14} />
  
                </span>
  
                {!publicMode && (
  
                  <p className="mt-2 break-all text-[11px] text-[#71809C]">
  
                    Button destination: {banner.buttonLink}
  
                  </p>
  
                )}
  
              </div>
  
            )}
  
            {!publicMode && (
  
              <div className="mt-4 border-t border-[#E5EAF5] pt-3">
  
                <p className="text-[11px] leading-5 text-[#71809C]">
  
                  {status === "ACTIVE"
  
                    ? "With these settings, the banner is eligible for homepage publication once saved."
  
                    : status === "SCHEDULED"
  
                      ? "This banner will become available when its promotional start date is reached."
  
                      : status === "EXPIRED"
  
                        ? "This promotional period has ended. The banner is not eligible for public display."
  
                        : status === "INVALID"
  
                          ? "Correct the promotional date range before saving."
  
                          : "This banner is not currently eligible for homepage publication."}
  
                </p>
  
              </div>
  
            )}
  
          </div>
  
        )}
  
      </div>
    );
  }