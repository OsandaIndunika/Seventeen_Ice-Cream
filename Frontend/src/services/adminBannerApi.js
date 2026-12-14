// =========================================================
// adminBannerApi.js
//
// Seventeen Ice Cream - Factory Manager Offer Banner Management
//
// PREVIOUS RESPONSIBILITY:
//
// ADMIN
//
// UPDATED RESPONSIBILITY:
//
// FACTORY_MANAGER
//
// Backend:
//
// AdminOfferBannerController.java
// OfferBannerService.java
// OfferBannerRepository.java
//
// Database:
//
// public.offer_banners
// public.app_users
//
// Authorization:
//
// FACTORY_MANAGER only
//
// Authentication:
//
// Authorization: Bearer JWT_TOKEN
//
// IMPORTANT:
//
// Existing filename, API paths and exported function names
// are intentionally preserved for frontend compatibility.
//
// The existing /api/admin/banners API is now authorized
// for Factory Manager through Spring Security.
//
// Public homepage banner retrieval remains unchanged.
// =========================================================

// =========================================================
// API CONFIGURATION
// =========================================================

const API_BASE = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8080"
).replace(/\/+$/, "");

const BANNER_API =
  `${API_BASE}/api/admin/banners`;

const AUTH_STORAGE_KEY =
  "seventeen_auth";

// =========================================================
// IMAGE VALIDATION SETTINGS
//
// Matches OfferBannerService.java.
//
// Existing image restrictions preserved.
// =========================================================

export const MAX_BANNER_IMAGE_SIZE =
  5 * 1024 * 1024;

export const MAX_BANNER_IMAGE_WIDTH =
  4096;

export const MAX_BANNER_IMAGE_HEIGHT =
  4096;

export const MAX_BANNER_IMAGE_PIXELS =
  12000000;

export const ALLOWED_BANNER_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

// =========================================================
// API ERROR CLASS
//
// Allows frontend components to inspect:
//
// error.message
// error.status
// error.data
// =========================================================

export class BannerApiError extends Error {

  constructor(
    message,
    status = 0,
    data = null
  ) {

    super(message);

    this.name =
      "BannerApiError";

    this.status =
      status;

    this.data =
      data;
  }
}

// =========================================================
// RETRIEVE EXISTING JWT TOKEN
//
// Uses the existing seventeen_auth storage key.
//
// Supports localStorage and sessionStorage.
//
// No new authentication storage is introduced.
//
// The authenticated Factory Manager uses the
// existing JWT authentication mechanism.
//
// Actual role authorization is enforced by Spring Boot.
// =========================================================

function getToken() {

  const storageValues = [
    localStorage.getItem(AUTH_STORAGE_KEY),
    sessionStorage.getItem(AUTH_STORAGE_KEY),
  ];

  for (const raw of storageValues) {

    if (!raw) {
      continue;
    }

    try {

      const auth =
        JSON.parse(raw);

      const token =
        typeof auth === "string"
          ? auth
          : (
              auth?.token ||
              auth?.accessToken ||
              auth?.jwt ||
              auth?.jwtToken ||
              auth?.data?.token ||
              auth?.data?.accessToken
            );

      if (
        typeof token === "string" &&
        token.trim()
      ) {

        return token
          .replace(/^Bearer\s+/i, "")
          .trim();
      }

    } catch {

      // Support a directly stored JWT token.

      const directToken =
        raw
          .replace(/^Bearer\s+/i, "")
          .trim();

      if (
        /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/
          .test(directToken)
      ) {

        return directToken;
      }
    }
  }

  return null;
}

// =========================================================
// REQUIRE FACTORY MANAGER AUTHENTICATION
//
// UPDATED:
//
// Offer Banner Management now requires an authenticated
// Factory Manager account.
//
// Existing JWT token handling preserved.
//
// Role authorization is enforced by:
//
// SecurityConfig.java
// AdminOfferBannerController.java
// OfferBannerService.java
// OfferBannerRepository.java
//
// No frontend role override is performed.
// =========================================================

function requireToken() {

  const token =
    getToken();

  if (!token) {

    throw new BannerApiError(
      "Factory Manager authentication is required. " +
      "Please log in again.",
      401
    );
  }

  return token;
}

// =========================================================
// VALIDATE BANNER ID
//
// PostgreSQL banner IDs are positive integers.
//
// Strings are accepted to avoid unnecessarily
// converting BIGINT identifiers into numbers.
// =========================================================

function validateBannerId(bannerId) {

  if (
    typeof bannerId !== "number" &&
    typeof bannerId !== "string"
  ) {

    throw new BannerApiError(
      "A valid banner ID is required.",
      400
    );
  }

  if (
    typeof bannerId === "number" &&
    !Number.isSafeInteger(bannerId)
  ) {

    throw new BannerApiError(
      "Invalid banner ID.",
      400
    );
  }

  const id =
    String(bannerId).trim();

  if (!/^[1-9]\d*$/.test(id)) {

    throw new BannerApiError(
      "A valid banner ID is required.",
      400
    );
  }

  return id;
}

// =========================================================
// VALIDATE DISPLAY ORDER
//
// Matches PostgreSQL INTEGER.
// =========================================================

function validateDisplayOrder(value) {

  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (
      typeof value === "string" &&
      !value.trim()
    )
  ) {

    throw new BannerApiError(
      "Display order is required.",
      400
    );
  }

  const order =
    Number(value);

  if (
    !Number.isInteger(order) ||
    order < 0 ||
    order > 2147483647
  ) {

    throw new BannerApiError(
      "Display order must be a non-negative integer.",
      400
    );
  }

  return order;
}

// =========================================================
// NORMALIZE REQUIRED TEXT
// =========================================================

function requiredText(
  value,
  fieldName,
  maxLength
) {

  const text =
    typeof value === "string"
      ? value.trim()
      : "";

  if (!text) {

    throw new BannerApiError(
      `${fieldName} is required.`,
      400
    );
  }

  if (text.length > maxLength) {

    throw new BannerApiError(
      `${fieldName} cannot exceed ` +
      `${maxLength} characters.`,
      400
    );
  }

  if (text.includes("\0")) {

    throw new BannerApiError(
      `${fieldName} contains invalid characters.`,
      400
    );
  }

  return text;
}

// =========================================================
// NORMALIZE OPTIONAL TEXT
//
// Empty optional fields are sent as NULL.
// =========================================================

function optionalText(
  value,
  fieldName,
  maxLength
) {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {

    return null;
  }

  if (typeof value !== "string") {

    throw new BannerApiError(
      `${fieldName} must be text.`,
      400
    );
  }

  const text =
    value.trim();

  if (!text) {

    return null;
  }

  if (text.length > maxLength) {

    throw new BannerApiError(
      `${fieldName} cannot exceed ` +
      `${maxLength} characters.`,
      400
    );
  }

  if (text.includes("\0")) {

    throw new BannerApiError(
      `${fieldName} contains invalid characters.`,
      400
    );
  }

  return text;
}

// =========================================================
// VALIDATE DATE
//
// Expected format:
//
// YYYY-MM-DD
//
// Dates are not converted into UTC timestamps.
//
// Offer dates use calendar dates, matching
// Spring Boot LocalDate and PostgreSQL DATE.
//
// Existing promotional date validation preserved.
// =========================================================

function normalizeDate(
  value,
  fieldName
) {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {

    return null;
  }

  if (typeof value !== "string") {

    throw new BannerApiError(
      `${fieldName} must use YYYY-MM-DD format.`,
      400
    );
  }

  const date =
    value.trim();

  if (!date) {

    return null;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {

    throw new BannerApiError(
      `${fieldName} must use YYYY-MM-DD format.`,
      400
    );
  }

  const [
    year,
    month,
    day,
  ] = date
    .split("-")
    .map(Number);

  if (
    year < 1 ||
    month < 1 ||
    month > 12
  ) {

    throw new BannerApiError(
      `${fieldName} is invalid.`,
      400
    );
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

  if (
    day < 1 ||
    day > daysInMonth[month - 1]
  ) {

    throw new BannerApiError(
      `${fieldName} is invalid.`,
      400
    );
  }

  return date;
}

// =========================================================
// VALIDATE BUTTON DESTINATION
//
// Matches the existing backend internal-path policy.
//
// Allowed examples:
//
// /
// /shop
// /flavours
// /products
// /contact
//
// External URLs, JavaScript URLs, encoded paths,
// query strings and fragments are not permitted.
//
// Existing button link security remains unchanged.
// =========================================================

function normalizeButtonLink(value) {

  const link =
    optionalText(
      value,
      "Button destination",
      500
    );

  if (!link) {

    return null;
  }

  const safeInternalPath =
    /^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]*$/;

  if (!safeInternalPath.test(link)) {

    throw new BannerApiError(
      "Button destination must be a safe internal " +
      "website path such as /shop or /flavours.",
      400
    );
  }

  return link;
}

// =========================================================
// NORMALIZE BANNER METADATA
//
// Matches OfferBannerRequest.java.
//
// Only permitted request DTO fields are included.
//
// Factory Manager IDs, Administrator IDs and
// database timestamps must never be supplied
// by the frontend.
//
// The backend resolves the authenticated user
// responsible for banner creation or modification.
//
// For creation:
//
// displayOrder defaults to 0.
// active defaults to false.
//
// For editing:
//
// Omitted displayOrder and active values are sent
// as NULL so that the backend preserves them.
//
// Other optional fields are treated as a complete
// replacement of the banner metadata.
// =========================================================

export function normalizeBannerData(
  bannerData,
  { creating = false } = {}
) {

  if (
    !bannerData ||
    typeof bannerData !== "object" ||
    Array.isArray(bannerData)
  ) {

    throw new BannerApiError(
      "Banner information is required.",
      400
    );
  }

  // =======================================================
  // TITLE
  // =======================================================

  const title =
    requiredText(
      bannerData.title,
      "Banner title",
      150
    );

  // =======================================================
  // DESCRIPTION
  // =======================================================

  const description =
    optionalText(
      bannerData.description,
      "Banner description",
      1000
    );

  // =======================================================
  // IMAGE ALTERNATIVE TEXT
  // =======================================================

  const altText =
    requiredText(
      bannerData.altText,
      "Image alternative text",
      200
    );

  // =======================================================
  // OPTIONAL PROMOTIONAL BUTTON
  // =======================================================

  const buttonText =
    optionalText(
      bannerData.buttonText,
      "Button text",
      50
    );

  const buttonLink =
    normalizeButtonLink(
      bannerData.buttonLink
    );

  if (
    Boolean(buttonText) !==
    Boolean(buttonLink)
  ) {

    throw new BannerApiError(
      "Button text and button destination must " +
      "both be provided or both omitted.",
      400
    );
  }

  // =======================================================
  // PROMOTIONAL DATES
  // =======================================================

  const startDate =
    normalizeDate(
      bannerData.startDate,
      "Offer start date"
    );

  const endDate =
    normalizeDate(
      bannerData.endDate,
      "Offer end date"
    );

  if (
    startDate &&
    endDate &&
    endDate < startDate
  ) {

    throw new BannerApiError(
      "Offer end date cannot be before " +
      "the start date.",
      400
    );
  }

  // =======================================================
  // DISPLAY ORDER
  // =======================================================

  let displayOrder =
    creating ? 0 : null;

  if (
    bannerData.displayOrder !== undefined &&
    bannerData.displayOrder !== null &&
    bannerData.displayOrder !== ""
  ) {

    displayOrder =
      validateDisplayOrder(
        bannerData.displayOrder
      );
  }

  // =======================================================
  // ACTIVATION SETTING
  //
  // Factory Manager controls banner activation.
  //
  // Existing activation validation preserved.
  // =======================================================

  let active =
    creating ? false : null;

  if (
    bannerData.active !== undefined &&
    bannerData.active !== null
  ) {

    if (
      typeof bannerData.active !== "boolean"
    ) {

      throw new BannerApiError(
        "Banner activation setting must be true or false.",
        400
      );
    }

    active =
      bannerData.active;
  }

  // =======================================================
  // REQUEST DTO
  //
  // Existing request fields preserved.
  // =======================================================

  return {

    title,

    description,

    altText,

    buttonText,

    buttonLink,

    startDate,

    endDate,

    displayOrder,

    active,
  };
}

// =========================================================
// VALIDATE UPLOADED BANNER IMAGE
//
// Frontend performs basic validation.
//
// The Spring Boot backend remains responsible for:
//
// - Actual image signature validation.
// - Actual image decoding.
// - Dimension validation.
// - Image format verification.
// - File size enforcement.
//
// Existing image upload restrictions preserved.
// =========================================================

export function validateBannerImage(
  imageFile,
  { required = true } = {}
) {

  if (!imageFile) {

    if (required) {

      throw new BannerApiError(
        "A banner image is required.",
        400
      );
    }

    return null;
  }

  if (!(imageFile instanceof Blob)) {

    throw new BannerApiError(
      "Please select a valid banner image.",
      400
    );
  }

  if (imageFile.size <= 0) {

    throw new BannerApiError(
      "The selected banner image is empty.",
      400
    );
  }

  if (
    imageFile.size >
    MAX_BANNER_IMAGE_SIZE
  ) {

    throw new BannerApiError(
      "Banner image cannot exceed 5 MB.",
      413
    );
  }

  let contentType =
    String(imageFile.type || "")
      .toLowerCase();

  if (
    contentType === "image/jpg" ||
    contentType === "image/pjpeg"
  ) {

    contentType =
      "image/jpeg";
  }

  if (
    contentType &&
    contentType !== "application/octet-stream" &&
    !ALLOWED_BANNER_IMAGE_TYPES.includes(contentType)
  ) {

    throw new BannerApiError(
      "Only JPEG, PNG and WebP banner " +
      "images are supported.",
      415
    );
  }

  if (
    imageFile.name &&
    imageFile.name.length > 255
  ) {

    throw new BannerApiError(
      "Image filename cannot exceed 255 characters.",
      400
    );
  }

  return imageFile;
}

// =========================================================
// OPTIONAL FRONTEND IMAGE DIMENSION VALIDATION
//
// Can be called from BannerUploadForm.jsx before
// uploading an image.
//
// This provides immediate validation feedback.
//
// Backend validation is still required.
//
// Existing maximum dimensions and decoded image
// pixel limits remain unchanged.
// =========================================================

export async function validateBannerImageDimensions(
  imageFile
) {

  validateBannerImage(
    imageFile,
    {
      required: true,
    }
  );

  const objectUrl =
    URL.createObjectURL(imageFile);

  try {

    const dimensions =
      await new Promise(
        (resolve, reject) => {

          const image =
            new Image();

          image.onload = () => {

            resolve({

              width:
                image.naturalWidth,

              height:
                image.naturalHeight,
            });
          };

          image.onerror = () => {

            reject(
              new BannerApiError(
                "The selected image could not be read.",
                400
              )
            );
          };

          image.src =
            objectUrl;
        }
      );

    const {
      width,
      height,
    } = dimensions;

    if (
      width <= 0 ||
      height <= 0
    ) {

      throw new BannerApiError(
        "The selected image has invalid dimensions.",
        400
      );
    }

    if (
      width > MAX_BANNER_IMAGE_WIDTH ||
      height > MAX_BANNER_IMAGE_HEIGHT
    ) {

      throw new BannerApiError(
        "Banner image dimensions cannot exceed " +
        "4096 x 4096 pixels.",
        400
      );
    }

    if (
      width * height >
      MAX_BANNER_IMAGE_PIXELS
    ) {

      throw new BannerApiError(
        "Banner image exceeds the maximum " +
        "allowed decoded image size.",
        400
      );
    }

    return {

      width,

      height,

      aspectRatio:
        width / height,
    };

  } finally {

    URL.revokeObjectURL(
      objectUrl
    );
  }
}

// =========================================================
// BUILD MULTIPART FORM DATA
//
// Matches:
//
// @RequestPart("data")
// OfferBannerRequest request
//
// @RequestPart("image")
// MultipartFile image
//
// IMPORTANT:
//
// Do not manually set the multipart Content-Type.
//
// The browser generates the correct boundary.
//
// Existing upload structure preserved.
// =========================================================

function buildBannerFormData(
  bannerData,
  imageFile,
  { creating = false } = {}
) {

  const normalizedData =
    normalizeBannerData(
      bannerData,
      {
        creating,
      }
    );

  const validatedImage =
    validateBannerImage(
      imageFile,
      {
        required: creating,
      }
    );

  const formData =
    new FormData();

  // JSON metadata part.

  formData.append(

    "data",

    new Blob(
      [
        JSON.stringify(
          normalizedData
        ),
      ],
      {
        type: "application/json",
      }
    )
  );

  // Optional image part during editing.

  if (validatedImage) {

    formData.append(

      "image",

      validatedImage,

      validatedImage.name ||
        "banner-image"
    );
  }

  return formData;
}

// =========================================================
// BUILD AUTHENTICATED REQUEST HEADERS
//
// Existing JWT authorization header preserved.
//
// Factory Manager authentication is now required
// for the banner management endpoints.
// =========================================================

function buildHeaders({
  json = false,
  image = false,
} = {}) {

  const headers = {

    Authorization:
      `Bearer ${requireToken()}`,

    Accept:
      image
        ? "image/jpeg, image/png, image/webp"
        : "application/json",
  };

  if (json) {

    headers["Content-Type"] =
      "application/json";
  }

  return headers;
}

// =========================================================
// READ BACKEND RESPONSE
//
// Handles JSON, Spring Boot error responses,
// empty responses and plain-text errors.
// =========================================================

async function readResponseData(response) {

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
}

// =========================================================
// GET BACKEND ERROR MESSAGE
//
// Existing backend error messages are preserved.
//
// HTTP 403 fallback now reflects the Factory Manager's
// responsibility for Offer Banner Management.
//
// Other error responses remain unchanged.
// =========================================================

function getErrorMessage(
  status,
  data,
  fallback
) {

  if (data && typeof data === "object") {

    const messages = [

      data.message,

      data.detail,

      data.reason,
    ];

    for (const message of messages) {

      if (
        typeof message === "string" &&
        message.trim() &&
        message !== "No message available"
      ) {

        return message.trim();
      }
    }

    if (Array.isArray(data.errors)) {

      const validationMessages =
        data.errors
          .map(
            (error) =>
              error?.defaultMessage ||
              error?.message
          )
          .filter(
            (message) =>
              typeof message === "string" &&
              message.trim()
          );

      if (validationMessages.length > 0) {

        return validationMessages.join(" ");
      }
    }
  }

  if (
    typeof data === "string" &&
    data.trim() &&
    data.length <= 500 &&
    !data.trim().startsWith("<")
  ) {

    return data.trim();
  }

  switch (status) {

    case 400:

      return (
        "Invalid banner information. " +
        "Please check the submitted details."
      );

    case 401:

      return (
        "Your authentication is missing or has expired. " +
        "Please log in again."
      );

    case 403:

      return (
        "Only Factory Managers have permission to manage " +
        "offer banners."
      );

    case 404:

      return (
        "The requested offer banner was not found " +
        "or has already been removed."
      );

    case 409:

      return (
        "The banner could not be updated because " +
        "of a conflicting operation. Please refresh."
      );

    case 413:

      return (
        "The uploaded image or request exceeds " +
        "the permitted upload size."
      );

    case 415:

      return (
        "Unsupported banner image or request format. " +
        "Use JPEG, PNG or a supported WebP image."
      );

    case 500:

      return (
        "An internal server error occurred while " +
        "processing the offer banner."
      );

    default:

      return (
        fallback ||
        `Banner request failed with HTTP ${status}.`
      );
  }
}

// =========================================================
// COMMON AUTHENTICATED API REQUEST
//
// Existing API:
//
// /api/admin/banners
//
// Updated authorized role:
//
// FACTORY_MANAGER
//
// Supports:
//
// GET
// POST
// PUT
// PATCH
// DELETE
//
// Multipart requests.
// JSON requests.
// Binary image responses.
//
// No automatic retries are performed for mutations.
//
// This avoids creating duplicate banners when
// a network failure occurs after a successful upload.
//
// Existing request and response handling preserved.
// =========================================================

async function request(
  path = "",
  {
    method = "GET",
    body,
    json = false,
    image = false,
    signal,
    fallback = "Unable to complete banner request.",
  } = {}
) {

  const headers =
    buildHeaders({
      json,
      image,
    });

  const url =
    `${BANNER_API}${path}`;

  try {

    const response =
      await fetch(
        url,
        {

          method,

          headers,

          body,

          signal,

          cache: "no-store",
        }
      );

    // =====================================================
    // FAILED RESPONSE
    // =====================================================

    if (!response.ok) {

      const data =
        await readResponseData(
          response
        );

      throw new BannerApiError(

        getErrorMessage(

          response.status,

          data,

          fallback
        ),

        response.status,

        data
      );
    }

    // =====================================================
    // BINARY IMAGE RESPONSE
    //
    // Protected Factory Manager image previews.
    //
    // Existing image validation preserved.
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
        !ALLOWED_BANNER_IMAGE_TYPES.includes(
          contentType
        )
      ) {

        throw new BannerApiError(
          "The server returned an invalid banner image.",
          502
        );
      }

      if (
        blob.size <= 0 ||
        blob.size > MAX_BANNER_IMAGE_SIZE
      ) {

        throw new BannerApiError(
          "The server returned an invalid banner image size.",
          502
        );
      }

      return blob;
    }

    // =====================================================
    // EMPTY SUCCESS RESPONSE
    // =====================================================

    if (response.status === 204) {

      return null;
    }

    // =====================================================
    // JSON SUCCESS RESPONSE
    // =====================================================

    const data =
      await readResponseData(
        response
      );

    if (
      data === null ||
      typeof data !== "object"
    ) {

      throw new BannerApiError(
        "Invalid banner response received from the server.",
        502,
        data
      );
    }

    return data;

  } catch (error) {

    // Preserve aborted requests.

    if (error?.name === "AbortError") {

      throw error;
    }

    // Preserve known API errors.

    if (error instanceof BannerApiError) {

      throw error;
    }

    // Network and connection failures.

    throw new BannerApiError(
      "Unable to connect to the banner management server. " +
      "Please check whether Spring Boot is running.",
      0
    );
  }
}

// =========================================================
// RESPONSE VALIDATION HELPERS
//
// Existing response validation remains unchanged.
// =========================================================

function requireArray(
  data,
  label
) {

  if (!Array.isArray(data)) {

    throw new BannerApiError(
      `Invalid ${label} response received from server.`,
      502,
      data
    );
  }

  return data;
}

function requireBanner(data) {

  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    data.id === null ||
    data.id === undefined ||
    typeof data.title !== "string"
  ) {

    throw new BannerApiError(
      "Invalid offer banner response received from server.",
      502,
      data
    );
  }

  return data;
}

// =========================================================
// 1. GET ALL NONREMOVED OFFER BANNERS
//
// GET /api/admin/banners
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Includes:
//
// ACTIVE
// INACTIVE
// SCHEDULED
// EXPIRED
//
// Removed banners are excluded.
//
// Existing banner response fields and ordering
// remain unchanged.
// =========================================================

export async function getBanners(
  { signal } = {}
) {

  const data =
    await request(
      "",
      {
        signal,

        fallback:
          "Unable to retrieve offer banners.",
      }
    );

  return requireArray(
    data,
    "offer banners"
  ).map(requireBanner);
}

// =========================================================
// 2. GET INDIVIDUAL OFFER BANNER
//
// GET /api/admin/banners/{bannerId}
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Existing banner metadata retrieval preserved.
// =========================================================

export async function getBanner(
  bannerId,
  { signal } = {}
) {

  const id =
    validateBannerId(
      bannerId
    );

  const data =
    await request(
      `/${id}`,
      {
        signal,

        fallback:
          "Unable to retrieve selected offer banner.",
      }
    );

  return requireBanner(data);
}

// =========================================================
// 3. GET BANNER SUMMARY
//
// GET /api/admin/banners/summary
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Expected response:
//
// {
//   totalBanners: 8,
//   activeBanners: 3,
//   inactiveBanners: 1,
//   scheduledBanners: 2,
//   expiredBanners: 2
// }
//
// Existing response validation preserved.
// =========================================================

export async function getBannerSummary(
  { signal } = {}
) {

  const data =
    await request(
      "/summary",
      {
        signal,

        fallback:
          "Unable to retrieve banner summary.",
      }
    );

  if (
    !data ||
    Array.isArray(data)
  ) {

    throw new BannerApiError(
      "Invalid banner summary response.",
      502,
      data
    );
  }

  const fields = [

    "totalBanners",

    "activeBanners",

    "inactiveBanners",

    "scheduledBanners",

    "expiredBanners",
  ];

  for (const field of fields) {

    if (
      !Number.isSafeInteger(data[field]) ||
      data[field] < 0
    ) {

      throw new BannerApiError(
        `Invalid banner summary field: ${field}.`,
        502,
        data
      );
    }
  }

  return data;
}

// =========================================================
// 4. GET NEXT SUGGESTED DISPLAY ORDER
//
// GET /api/admin/banners/next-order
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Backend response:
//
// {
//   "nextDisplayOrder": 5
// }
//
// This function returns the numeric order value.
//
// Factory Manager may use or change the suggested
// display order.
// =========================================================

export async function getNextDisplayOrder(
  { signal } = {}
) {

  const data =
    await request(
      "/next-order",
      {
        signal,

        fallback:
          "Unable to retrieve suggested banner order.",
      }
    );

  const order =
    data?.nextDisplayOrder;

  if (
    !Number.isInteger(order) ||
    order < 0 ||
    order > 2147483647
  ) {

    throw new BannerApiError(
      "Invalid suggested banner order received from server.",
      502,
      data
    );
  }

  return order;
}

// =========================================================
// 5. GET PROTECTED FACTORY MANAGER BANNER IMAGE
//
// GET /api/admin/banners/{bannerId}/image
//
// Returns a Blob.
//
// FACTORY_MANAGER authentication required.
//
// Supports previews of active, inactive,
// scheduled and expired banners.
//
// Removed banners remain unavailable.
//
// Public homepage image retrieval uses its separate
// existing public API.
// =========================================================

export async function getBannerImage(
  bannerId,
  { signal } = {}
) {

  const id =
    validateBannerId(
      bannerId
    );

  return request(
    `/${id}/image`,
    {

      signal,

      image: true,

      fallback:
        "Unable to retrieve banner preview image.",
    }
  );
}

// =========================================================
// CREATE TEMPORARY FACTORY MANAGER IMAGE PREVIEW URL
//
// Usage:
//
// const previewUrl =
//   await getBannerImageObjectUrl(bannerId);
//
// Assign previewUrl to an image element.
//
// IMPORTANT:
//
// The calling component must release the URL:
//
// URL.revokeObjectURL(previewUrl);
//
// when it is replaced or no longer needed.
//
// Existing protected image preview functionality
// remains unchanged.
// =========================================================

export async function getBannerImageObjectUrl(
  bannerId,
  options = {}
) {

  const imageBlob =
    await getBannerImage(
      bannerId,
      options
    );

  return URL.createObjectURL(
    imageBlob
  );
}

// =========================================================
// 6. CREATE NEW OFFER BANNER
//
// POST /api/admin/banners
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Content-Type:
//
// multipart/form-data
//
// Required request parts:
//
// data  - JSON metadata
// image - Uploaded image
//
// Returns the created OfferBannerResponse.
//
// The authenticated Factory Manager identity is
// recorded by the backend.
//
// Existing image validation and metadata
// submission remain unchanged.
// =========================================================

export async function createBanner(
  bannerData,
  imageFile,
  { signal } = {}
) {

  const formData =
    buildBannerFormData(
      bannerData,
      imageFile,
      {
        creating: true,
      }
    );

  const data =
    await request(
      "",
      {

        method: "POST",

        body: formData,

        signal,

        fallback:
          "Unable to create new offer banner.",
      }
    );

  return requireBanner(data);
}

// =========================================================
// 7. UPDATE EXISTING OFFER BANNER
//
// PUT /api/admin/banners/{bannerId}
//
// Authorized role:
//
// FACTORY_MANAGER
//
// If imageFile is omitted or NULL:
//
// Preserve the existing uploaded image.
//
// If imageFile is provided:
//
// Replace the existing uploaded image.
//
// Returns updated OfferBannerResponse.
//
// Original creator and creation timestamps
// remain preserved by the backend.
// =========================================================

export async function updateBanner(
  bannerId,
  bannerData,
  imageFile = null,
  { signal } = {}
) {

  const id =
    validateBannerId(
      bannerId
    );

  const formData =
    buildBannerFormData(
      bannerData,
      imageFile,
      {
        creating: false,
      }
    );

  const data =
    await request(
      `/${id}`,
      {

        method: "PUT",

        body: formData,

        signal,

        fallback:
          "Unable to update offer banner.",
      }
    );

  return requireBanner(data);
}

// =========================================================
// 8. REPLACE EXISTING BANNER IMAGE ONLY
//
// PUT /api/admin/banners/{bannerId}/image
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Existing title, description, offer dates,
// button information and activation setting
// remain unchanged.
// =========================================================

export async function replaceBannerImage(
  bannerId,
  imageFile,
  { signal } = {}
) {

  const id =
    validateBannerId(
      bannerId
    );

  const validatedImage =
    validateBannerImage(
      imageFile,
      {
        required: true,
      }
    );

  const formData =
    new FormData();

  formData.append(

    "image",

    validatedImage,

    validatedImage.name ||
      "banner-image"
  );

  const data =
    await request(
      `/${id}/image`,
      {

        method: "PUT",

        body: formData,

        signal,

        fallback:
          "Unable to replace offer banner image.",
      }
    );

  return requireBanner(data);
}

// =========================================================
// 9. ACTIVATE OR DEACTIVATE OFFER BANNER
//
// PATCH /api/admin/banners/{bannerId}/status
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Request:
//
// {
//   "active": true
// }
//
// or
//
// {
//   "active": false
// }
//
// Activation does not bypass promotional dates.
//
// Existing homepage publication restrictions
// remain unchanged.
// =========================================================

export async function updateBannerStatus(
  bannerId,
  active,
  { signal } = {}
) {

  const id =
    validateBannerId(
      bannerId
    );

  if (typeof active !== "boolean") {

    throw new BannerApiError(
      "Banner activation setting must be true or false.",
      400
    );
  }

  const data =
    await request(
      `/${id}/status`,
      {

        method: "PATCH",

        json: true,

        body: JSON.stringify({
          active,
        }),

        signal,

        fallback:
          "Unable to update banner activation setting.",
      }
    );

  return requireBanner(data);
}

// =========================================================
// 10. UPDATE BANNER DISPLAY ORDER
//
// PATCH /api/admin/banners/{bannerId}/order
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Request:
//
// {
//   "displayOrder": 2
// }
//
// Lower display order values appear first.
//
// Existing homepage carousel ordering
// remains unchanged.
// =========================================================

export async function updateBannerOrder(
  bannerId,
  displayOrder,
  { signal } = {}
) {

  const id =
    validateBannerId(
      bannerId
    );

  const order =
    validateDisplayOrder(
      displayOrder
    );

  const data =
    await request(
      `/${id}/order`,
      {

        method: "PATCH",

        json: true,

        body: JSON.stringify({
          displayOrder: order,
        }),

        signal,

        fallback:
          "Unable to update banner display order.",
      }
    );

  return requireBanner(data);
}

// =========================================================
// 11. SOFT REMOVE OFFER BANNER
//
// DELETE /api/admin/banners/{bannerId}
//
// Authorized role:
//
// FACTORY_MANAGER
//
// Backend sets:
//
// active = FALSE
// removed_at = CURRENT_TIMESTAMP
//
// Existing database history is retained.
//
// Previously created Administrator banner records
// remain preserved.
//
// New management operations are attributed to
// the authenticated Factory Manager.
//
// Expected response:
//
// {
//   "success": true,
//   "bannerId": 12,
//   "message": "Offer banner removed successfully."
// }
// =========================================================

export async function removeBanner(
  bannerId,
  { signal } = {}
) {

  const id =
    validateBannerId(
      bannerId
    );

  const data =
    await request(
      `/${id}`,
      {

        method: "DELETE",

        signal,

        fallback:
          "Unable to remove offer banner.",
      }
    );

  if (data?.success !== true) {

    throw new BannerApiError(
      "Banner removal could not be confirmed. " +
      "Refresh the banner list before retrying.",
      502,
      data
    );
  }

  return data;
}

// =========================================================
// CONVENIENCE FUNCTIONS
//
// These use the existing backend endpoints.
//
// No additional API endpoints are required.
//
// Existing function names remain unchanged.
// =========================================================

export function activateBanner(
  bannerId,
  options = {}
) {

  return updateBannerStatus(
    bannerId,
    true,
    options
  );
}

export function deactivateBanner(
  bannerId,
  options = {}
) {

  return updateBannerStatus(
    bannerId,
    false,
    options
  );
}

// =========================================================
// EXPORT API CONFIGURATION
//
// Existing named export preserved.
// =========================================================

export {
  API_BASE as BANNER_API_BASE,
};

// =========================================================
// DEFAULT EXPORT
//
// Existing adminBannerApi name is intentionally
// preserved for frontend compatibility.
//
// Supports both named imports and default imports.
//
// The API now communicates with the Factory
// Manager-authorized offer banner endpoints.
//
// No additional frontend authentication storage,
// API configuration or dependencies are introduced.
// =========================================================

const adminBannerApi = {

  getBanners,

  getBanner,

  getBannerSummary,

  getNextDisplayOrder,

  getBannerImage,

  getBannerImageObjectUrl,

  createBanner,

  updateBanner,

  replaceBannerImage,

  updateBannerStatus,

  updateBannerOrder,

  removeBanner,

  activateBanner,

  deactivateBanner,

  normalizeBannerData,

  validateBannerImage,

  validateBannerImageDimensions,
};

export default adminBannerApi;