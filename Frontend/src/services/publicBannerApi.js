// =========================================================
// publicBannerApi.js
//
// Seventeen Ice Cream - Public Homepage Offer Banners
//
// Backend:
//
// PublicOfferBannerController.java
// OfferBannerService.java
// OfferBannerRepository.java
//
// Public API:
//
// GET /api/public/banners
// GET /api/public/banners/{bannerId}/image
//
// No customer authentication required.
// No JWT token required.
// No Administrator functionality.
//
// Only currently published promotional banners
// are returned by the Spring Boot backend.
// =========================================================

// =========================================================
// API CONFIGURATION
// =========================================================

const API_BASE = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
  ).replace(/\/+$/, "");
  
  const PUBLIC_BANNER_API =
    `${API_BASE}/api/public/banners`;
  
  // =========================================================
  // HOMEPAGE BANNER CONFIGURATION
  //
  // HomepageBannerCarousel.jsx can use these values.
  // =========================================================
  
  // Slide changes every 5 seconds.
  
  export const BANNER_SLIDE_INTERVAL =
    5000;
  
  // Refresh available banners every 30 seconds.
  
  export const BANNER_REFRESH_INTERVAL =
    30000;
  
  // =========================================================
  // SUPPORTED IMAGE CONTENT TYPES
  // =========================================================
  
  const ALLOWED_IMAGE_TYPES = [
  
    "image/jpeg",
  
    "image/png",
  
    "image/webp",
  ];
  
  // =========================================================
  // MAXIMUM BANNER IMAGE SIZE
  //
  // Matches OfferBannerService.java.
  // =========================================================
  
  const MAX_IMAGE_SIZE =
    5 * 1024 * 1024;
  
  // =========================================================
  // FACTORY TIME ZONE
  //
  // Matches the Spring Boot backend.
  // =========================================================
  
  const FACTORY_TIME_ZONE =
    "Asia/Colombo";
  
  // =========================================================
  // PUBLIC BANNER API ERROR
  // =========================================================
  
  export class PublicBannerApiError extends Error {
  
    constructor(
      message,
      status = 0,
      data = null
    ) {
  
      super(message);
  
      this.name =
        "PublicBannerApiError";
  
      this.status =
        status;
  
      this.data =
        data;
    }
  }
  
  // =========================================================
  // VALIDATE BANNER ID
  // =========================================================
  
  function normalizeBannerId(value) {
  
    if (
      typeof value !== "number" &&
      typeof value !== "string"
    ) {
  
      return null;
    }
  
    if (
      typeof value === "number" &&
      !Number.isSafeInteger(value)
    ) {
  
      return null;
    }
  
    const id =
      String(value).trim();
  
    if (!/^[1-9]\d*$/.test(id)) {
  
      return null;
    }
  
    return id;
  }
  
  // =========================================================
  // NORMALIZE OPTIONAL TEXT
  // =========================================================
  
  function normalizeText(value) {
  
    if (typeof value !== "string") {
  
      return "";
    }
  
    return value.trim();
  }
  
  // =========================================================
  // GET CURRENT FACTORY DATE
  //
  // Returns YYYY-MM-DD using Asia/Colombo.
  //
  // Does not depend on the customer's local timezone.
  //
  // Used as an additional frontend publication check.
  //
  // The backend remains authoritative.
  // =========================================================
  
  export function getFactoryToday() {
  
    const parts =
      new Intl.DateTimeFormat(
        "en-CA",
        {
  
          timeZone:
            FACTORY_TIME_ZONE,
  
          year:
            "numeric",
  
          month:
            "2-digit",
  
          day:
            "2-digit",
        }
      ).formatToParts(
        new Date()
      );
  
    const year =
      parts.find(
        (part) => part.type === "year"
      )?.value;
  
    const month =
      parts.find(
        (part) => part.type === "month"
      )?.value;
  
    const day =
      parts.find(
        (part) => part.type === "day"
      )?.value;
  
    return `${year}-${month}-${day}`;
  }
  
  // =========================================================
  // VALIDATE CALENDAR DATE
  //
  // Matches backend LocalDate format.
  // =========================================================
  
  function isValidDate(value) {
  
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
  
      return false;
    }
  
    const [
      year,
      month,
      day,
    ] = value
      .split("-")
      .map(Number);
  
    if (
      year < 1 ||
      month < 1 ||
      month > 12
    ) {
  
      return false;
    }
  
    const leapYear =
      year % 4 === 0 &&
      (
        year % 100 !== 0 ||
        year % 400 === 0
      );
  
    const daysInMonth = [
  
      31,
  
      leapYear ? 29 : 28,
  
      31,
  
      30,
  
      31,
  
      30,
  
      31,
  
      31,
  
      30,
  
      31,
  
      30,
  
      31,
    ];
  
    return (
      day >= 1 &&
      day <= daysInMonth[month - 1]
    );
  }
  
  // =========================================================
  // NORMALIZE OPTIONAL PROMOTIONAL DATE
  // =========================================================
  
  function normalizeOptionalDate(value) {
  
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
  
      return null;
    }
  
    return isValidDate(value)
      ? value
      : null;
  }
  
  // =========================================================
  // VALIDATE PUBLIC PROMOTIONAL BUTTON LINK
  //
  // Only internal website paths are allowed.
  //
  // Matches OfferBannerService.java.
  //
  // Invalid links are excluded from the homepage.
  // =========================================================
  
  export function isSafeBannerLink(value) {
  
    if (typeof value !== "string") {
  
      return false;
    }
  
    const link =
      value.trim();
  
    if (
      !link ||
      link.length > 500
    ) {
  
      return false;
    }
  
    return (
      /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]*$/
        .test(link)
    );
  }
  
  // =========================================================
  // CHECK PUBLICATION STATUS
  //
  // The backend already returns only currently
  // published banners.
  //
  // This frontend check provides additional
  // protection when an older list is still held
  // in React state.
  //
  // Publication eligibility uses:
  //
  // 1. active = true
  // 2. status = ACTIVE
  // 3. currentlyPublished = true
  // 4. No removal timestamp.
  // 5. Valid promotional date range.
  //
  // End date is inclusive.
  //
  // The browser clock is not a security authority.
  // =========================================================
  
  export function isBannerCurrentlyPublished(
    banner,
    today = getFactoryToday()
  ) {
  
    if (
      !banner ||
      typeof banner !== "object" ||
      Array.isArray(banner)
    ) {
  
      return false;
    }
  
    if (!isValidDate(today)) {
  
      return false;
    }
  
    // =======================================================
    // REMOVED BANNER
    // =======================================================
  
    if (
      banner.removedAt ||
      banner.removed_at ||
      banner.removed === true
    ) {
  
      return false;
    }
  
    // =======================================================
    // ADMIN ACTIVATION SETTING
    // =======================================================
  
    if (banner.active !== true) {
  
      return false;
    }
  
    // =======================================================
    // BACKEND CALCULATED STATUS
    // =======================================================
  
    const status =
      String(
        banner.status || ""
      )
        .trim()
        .toUpperCase();
  
    if (status !== "ACTIVE") {
  
      return false;
    }
  
    if (
      banner.currentlyPublished !== true
    ) {
  
      return false;
    }
  
    // =======================================================
    // PROMOTIONAL DATES
    // =======================================================
  
    const startDate =
      banner.startDate;
  
    const endDate =
      banner.endDate;
  
    if (
      startDate !== null &&
      startDate !== undefined &&
      startDate !== "" &&
      !isValidDate(startDate)
    ) {
  
      return false;
    }
  
    if (
      endDate !== null &&
      endDate !== undefined &&
      endDate !== "" &&
      !isValidDate(endDate)
    ) {
  
      return false;
    }
  
    if (
      startDate &&
      endDate &&
      endDate < startDate
    ) {
  
      return false;
    }
  
    // Future promotional banner.
  
    if (
      startDate &&
      today < startDate
    ) {
  
      return false;
    }
  
    // Expired promotional banner.
  
    if (
      endDate &&
      today > endDate
    ) {
  
      return false;
    }
  
    return true;
  }
  
  // =========================================================
  // GET PUBLIC BANNER IMAGE URL
  //
  // Accepts:
  //
  // 1. A complete banner object.
  //
  // 2. A banner ID.
  //
  // Examples:
  //
  // getPublicBannerImageUrl(banner)
  //
  // getPublicBannerImageUrl(12)
  //
  // Backend response:
  //
  // /api/public/banners/12/image?v=1796553000000
  //
  // The relative URL is converted into the
  // configured Spring Boot backend URL.
  //
  // Only the expected public banner image path
  // is accepted.
  //
  // External image URLs are not used.
  // =========================================================
  
  export function getPublicBannerImageUrl(
    bannerOrId
  ) {
  
    const banner =
      bannerOrId &&
      typeof bannerOrId === "object"
        ? bannerOrId
        : null;
  
    const id =
      normalizeBannerId(
        banner
          ? banner.id
          : bannerOrId
      );
  
    if (!id) {
  
      return "";
    }
  
    const expectedPath =
      `/api/public/banners/${id}/image`;
  
    let version =
      "";
  
    // =======================================================
    // PRESERVE VALID BACKEND IMAGE VERSION
    //
    // OfferBannerResponse.java returns a version
    // parameter based on updatedAt.
    // =======================================================
  
    if (
      typeof banner?.imageUrl === "string"
    ) {
  
      const suppliedUrl =
        banner.imageUrl.trim();
  
      const [
        path,
        query,
        ...extraParts
      ] = suppliedUrl.split("?");
  
      if (
        path === expectedPath &&
        extraParts.length === 0 &&
        query
      ) {
  
        const params =
          new URLSearchParams(query);
  
        const suppliedVersion =
          params.get("v");
  
        if (
          suppliedVersion &&
          /^\d{1,20}$/.test(suppliedVersion)
        ) {
  
          version =
            suppliedVersion;
        }
      }
    }
  
    // =======================================================
    // FALLBACK IMAGE VERSION
    // =======================================================
  
    if (
      !version &&
      banner?.updatedAt
    ) {
  
      const updatedTime =
        Date.parse(
          banner.updatedAt
        );
  
      if (
        Number.isFinite(updatedTime) &&
        updatedTime >= 0
      ) {
  
        version =
          String(updatedTime);
      }
    }
  
    // =======================================================
    // FINAL SAFE IMAGE URL
    // =======================================================
  
    const imageUrl =
      `${API_BASE}${expectedPath}`;
  
    return version
  
      ? `${imageUrl}?v=${encodeURIComponent(version)}`
  
      : imageUrl;
  }
  
  // =========================================================
  // NORMALIZE PUBLIC BANNER RESPONSE
  //
  // Only public homepage fields are retained.
  //
  // Administrator IDs, Administrator names,
  // original uploaded filenames and internal
  // audit information are not used.
  //
  // Invalid records return NULL.
  // =========================================================
  
  export function normalizePublicBanner(
    banner
  ) {
  
    if (
      !banner ||
      typeof banner !== "object" ||
      Array.isArray(banner)
    ) {
  
      return null;
    }
  
    const id =
      normalizeBannerId(
        banner.id
      );
  
    const title =
      normalizeText(
        banner.title
      );
  
    if (
      !id ||
      !title
    ) {
  
      return null;
    }
  
    if (
      !isBannerCurrentlyPublished(banner)
    ) {
  
      return null;
    }
  
    const imageUrl =
      getPublicBannerImageUrl(
        banner
      );
  
    if (!imageUrl) {
  
      return null;
    }
  
    // =======================================================
    // IMAGE CONTENT TYPE
    // =======================================================
  
    const imageContentType =
      normalizeText(
        banner.imageContentType
      ).toLowerCase();
  
    if (
      imageContentType &&
      !ALLOWED_IMAGE_TYPES.includes(
        imageContentType
      )
    ) {
  
      return null;
    }
  
    // =======================================================
    // DESCRIPTION AND ALTERNATIVE TEXT
    // =======================================================
  
    const description =
      normalizeText(
        banner.description
      );
  
    const altText =
      normalizeText(
        banner.altText
      ) || title;
  
    // =======================================================
    // OPTIONAL PROMOTIONAL BUTTON
    // =======================================================
  
    const requestedButtonText =
      normalizeText(
        banner.buttonText
      );
  
    const requestedButtonLink =
      normalizeText(
        banner.buttonLink
      );
  
    const validButton =
      Boolean(requestedButtonText) &&
      requestedButtonText.length <= 50 &&
      isSafeBannerLink(
        requestedButtonLink
      );
  
    // =======================================================
    // DISPLAY ORDER
    //
    // The public backend already returns
    // correctly ordered banner records.
    // =======================================================
  
    const rawDisplayOrder =
      banner.displayOrder;
  
    if (
      !Number.isInteger(rawDisplayOrder) ||
      rawDisplayOrder < 0 ||
      rawDisplayOrder > 2147483647
    ) {
  
      return null;
    }
  
    // =======================================================
    // NORMALIZED PUBLIC BANNER
    // =======================================================
  
    return {
  
      id:
        banner.id,
  
      title,
  
      description,
  
      altText,
  
      imageUrl,
  
      imageContentType:
        imageContentType || null,
  
      buttonText:
        validButton
          ? requestedButtonText
          : null,
  
      buttonLink:
        validButton
          ? requestedButtonLink
          : null,
  
      startDate:
        normalizeOptionalDate(
          banner.startDate
        ),
  
      endDate:
        normalizeOptionalDate(
          banner.endDate
        ),
  
      displayOrder:
        rawDisplayOrder,
  
      active:
        true,
  
      status:
        "ACTIVE",
  
      currentlyPublished:
        true,
  
      updatedAt:
        banner.updatedAt || null,
    };
  }
  
  // =========================================================
  // READ PUBLIC API ERROR RESPONSE
  // =========================================================
  
  async function readErrorResponse(response) {
  
    try {
  
      const text =
        await response.text();
  
      if (!text) {
  
        return null;
      }
  
      try {
  
        return JSON.parse(text);
  
      } catch {
  
        return text;
      }
  
    } catch (error) {
  
      if (error?.name === "AbortError") {
  
        throw error;
      }
  
      return null;
    }
  }
  
  // =========================================================
  // PUBLIC API ERROR MESSAGE
  // =========================================================
  
  function getErrorMessage(
    status,
    data,
    fallback
  ) {
  
    if (
      data &&
      typeof data === "object"
    ) {
  
      const message =
        data.message ||
        data.detail;
  
      if (
        typeof message === "string" &&
        message.trim() &&
        message !== "No message available"
      ) {
  
        return message.trim();
      }
    }
  
    switch (status) {
  
      case 401:
  
        return (
          "The public banner endpoint unexpectedly " +
          "requires authentication."
        );
  
      case 403:
  
        return (
          "Access to public promotional banners " +
          "was denied."
        );
  
      case 404:
  
        return (
          "The requested promotional banner " +
          "is no longer available."
        );
  
      case 500:
  
        return (
          "The server could not retrieve " +
          "promotional banners."
        );
  
      default:
  
        return (
          fallback ||
          `Public banner request failed with HTTP ${status}.`
        );
    }
  }
  
  // =========================================================
  // COMMON PUBLIC API REQUEST
  //
  // No Authorization header.
  //
  // No JWT.
  //
  // No authentication storage access.
  //
  // No cookies required.
  //
  // Requests are read-only.
  // =========================================================
  
  async function publicRequest(
    url,
    {
      signal,
      image = false,
      fallback = "Unable to retrieve promotional banners.",
    } = {}
  ) {
  
    try {
  
      const response =
        await fetch(
          url,
          {
  
            method:
              "GET",
  
            headers: {
  
              Accept:
                image
  
                  ? "image/jpeg, image/png, image/webp"
  
                  : "application/json",
            },
  
            credentials:
              "omit",
  
            cache:
              "no-store",
  
            signal,
          }
        );
  
      // =====================================================
      // FAILED REQUEST
      // =====================================================
  
      if (!response.ok) {
  
        const errorData =
          await readErrorResponse(
            response
          );
  
        throw new PublicBannerApiError(
  
          getErrorMessage(
  
            response.status,
  
            errorData,
  
            fallback
          ),
  
          response.status,
  
          errorData
        );
      }
  
      // =====================================================
      // IMAGE RESPONSE
      // =====================================================
  
      if (image) {
  
        const blob =
          await response.blob();
  
        const contentType =
          String(blob.type || "")
            .split(";")[0]
            .trim()
            .toLowerCase();
  
        if (
          !ALLOWED_IMAGE_TYPES.includes(
            contentType
          )
        ) {
  
          throw new PublicBannerApiError(
            "Invalid promotional banner image received.",
            502
          );
        }
  
        if (
          blob.size <= 0 ||
          blob.size > MAX_IMAGE_SIZE
        ) {
  
          throw new PublicBannerApiError(
            "Invalid promotional banner image size.",
            502
          );
        }
  
        return blob;
      }
  
      // =====================================================
      // JSON RESPONSE
      // =====================================================
  
      try {
  
        return await response.json();
  
      } catch (error) {
  
        if (error?.name === "AbortError") {
  
          throw error;
        }
  
        throw new PublicBannerApiError(
          "Invalid public banner response received.",
          502
        );
      }
  
    } catch (error) {
  
      if (error?.name === "AbortError") {
  
        throw error;
      }
  
      if (
        error instanceof PublicBannerApiError
      ) {
  
        throw error;
      }
  
      throw new PublicBannerApiError(
        "Unable to connect to the public banner server.",
        0
      );
    }
  }
  
  // =========================================================
  // 1. GET CURRENTLY PUBLISHED OFFER BANNERS
  //
  // GET /api/public/banners
  //
  // No login required.
  //
  // Backend publication rules:
  //
  // active = TRUE
  // removed_at IS NULL
  // start_date <= factory date
  // end_date >= factory date
  //
  // Null start and end dates are permitted.
  //
  // Backend ordering:
  //
  // display_order ASC
  // id DESC
  //
  // This function preserves the backend ordering.
  //
  // Invalid or duplicate banner records are excluded.
  // =========================================================
  
  export async function getActiveBanners(
    { signal } = {}
  ) {
  
    const data =
      await publicRequest(
        PUBLIC_BANNER_API,
        {
  
          signal,
  
          fallback:
            "Unable to load homepage offer banners.",
        }
      );
  
    if (!Array.isArray(data)) {
  
      throw new PublicBannerApiError(
        "Invalid homepage banner response. " +
        "An array of banners was expected.",
        502,
        data
      );
    }
  
    // Prevent duplicate banners in the carousel.
  
    const seenIds =
      new Set();
  
    const banners = [];
  
    for (const item of data) {
  
      const banner =
        normalizePublicBanner(
          item
        );
  
      if (!banner) {
  
        continue;
      }
  
      const id =
        String(banner.id);
  
      if (seenIds.has(id)) {
  
        continue;
      }
  
      seenIds.add(id);
  
      banners.push(
        banner
      );
    }
  
    return banners;
  }
  
  // =========================================================
  // 2. GET PUBLISHED BANNER IMAGE
  //
  // GET /api/public/banners/{bannerId}/image
  //
  // Returns the actual image as a Blob.
  //
  // This is optional for the public carousel.
  //
  // Normally the homepage can use:
  //
  // <img src={banner.imageUrl} />
  //
  // Direct image URLs do not require JWT.
  //
  // Use this function when explicit image fetching
  // or image-response validation is required.
  // =========================================================
  
  export async function getPublicBannerImage(
    bannerOrId,
    { signal } = {}
  ) {
  
    const imageUrl =
      getPublicBannerImageUrl(
        bannerOrId
      );
  
    if (!imageUrl) {
  
      throw new PublicBannerApiError(
        "A valid public banner ID is required.",
        400
      );
    }
  
    return publicRequest(
      imageUrl,
      {
  
        signal,
  
        image: true,
  
        fallback:
          "Unable to retrieve promotional banner image.",
      }
    );
  }
  
  // =========================================================
  // CREATE TEMPORARY PUBLIC IMAGE OBJECT URL
  //
  // Optional helper.
  //
  // The calling component must release the
  // generated URL using URL.revokeObjectURL().
  // =========================================================
  
  export async function getPublicBannerImageObjectUrl(
    bannerOrId,
    options = {}
  ) {
  
    const blob =
      await getPublicBannerImage(
        bannerOrId,
        options
      );
  
    return URL.createObjectURL(
      blob
    );
  }
  
  // =========================================================
  // FILTER EXISTING HOMEPAGE BANNER STATE
  //
  // Can be used by HomepageBannerCarousel.jsx
  // to exclude banners whose offer period has
  // expired while the customer remains on the page.
  //
  // Server refreshes are still needed to detect
  // Administrator deactivation and removal.
  // =========================================================
  
  export function filterCurrentlyPublishedBanners(
    banners
  ) {
  
    if (!Array.isArray(banners)) {
  
      return [];
    }
  
    const today =
      getFactoryToday();
  
    return banners.filter(
      (banner) =>
        isBannerCurrentlyPublished(
          banner,
          today
        )
    );
  }
  
  // =========================================================
  // FORMAT PROMOTIONAL DATE
  //
  // Example:
  //
  // 2026-12-15
  //
  // becomes:
  //
  // 15 Dec 2026
  //
  // UTC is used here only for formatting a calendar
  // date without shifting it to another day.
  // =========================================================
  
  export function formatBannerDate(value) {
  
    if (!isValidDate(value)) {
  
      return "";
    }
  
    const date =
      new Date(
        `${value}T00:00:00Z`
      );
  
    return new Intl.DateTimeFormat(
      "en-GB",
      {
  
        day:
          "numeric",
  
        month:
          "short",
  
        year:
          "numeric",
  
        timeZone:
          "UTC",
      }
    ).format(date);
  }
  
  // =========================================================
  // FORMAT PROMOTIONAL DATE RANGE
  //
  // Examples:
  //
  // 15 Dec 2026 - 31 Dec 2026
  //
  // Valid until 31 Dec 2026
  //
  // Available from 15 Dec 2026
  //
  // If no dates exist, returns an empty string.
  // =========================================================
  
  export function formatBannerDateRange(
    banner
  ) {
  
    if (!banner) {
  
      return "";
    }
  
    const startDate =
      formatBannerDate(
        banner.startDate
      );
  
    const endDate =
      formatBannerDate(
        banner.endDate
      );
  
    if (
      startDate &&
      endDate
    ) {
  
      if (startDate === endDate) {
  
        return startDate;
      }
  
      return `${startDate} - ${endDate}`;
    }
  
    if (startDate) {
  
      return `Available from ${startDate}`;
    }
  
    if (endDate) {
  
      return `Valid until ${endDate}`;
    }
  
    return "";
  }
  
  // =========================================================
  // EXPORT API CONFIGURATION
  // =========================================================
  
  export {
  
    API_BASE as PUBLIC_BANNER_API_BASE,
  };
  
  // =========================================================
  // DEFAULT EXPORT
  //
  // Supports both named imports and default imports.
  // =========================================================
  
  const publicBannerApi = {
  
    getActiveBanners,
  
    getPublicBannerImage,
  
    getPublicBannerImageUrl,
  
    getPublicBannerImageObjectUrl,
  
    normalizePublicBanner,
  
    isBannerCurrentlyPublished,
  
    filterCurrentlyPublishedBanners,
  
    isSafeBannerLink,
  
    getFactoryToday,
  
    formatBannerDate,
  
    formatBannerDateRange,
  };
  
  export default publicBannerApi;