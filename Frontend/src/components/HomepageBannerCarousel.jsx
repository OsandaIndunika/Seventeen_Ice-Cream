import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  ArrowRight,
  CalendarDays,
  Sparkles,
  IceCreamCone,
  Gift,
  Star,
  Heart,
} from "lucide-react";

// =========================================================
// PUBLIC BANNER API
//
// Existing backend endpoints:
//
// GET /api/public/banners
// GET /api/public/banners/{bannerId}/image
//
// Database:
//
// public.offer_banners
//
// No JWT authentication required.
//
// Existing API functionality remains unchanged.
// =========================================================

import {
  getActiveBanners,
  filterCurrentlyPublishedBanners,
  formatBannerDateRange,
  isSafeBannerLink,
  BANNER_SLIDE_INTERVAL,
  BANNER_REFRESH_INTERVAL,
} from "../services/publicBannerApi";

// =========================================================
// EXISTING CAROUSEL CONFIGURATION
// =========================================================

const SWIPE_THRESHOLD = 50;

const REQUEST_TIMEOUT = 15000;

// =========================================================
// UPDATED SEVENTEEN ICE CREAM BRAND THEME
//
// Navy Blue:  #17265B
// Royal Blue: #3654FF
// Deep Blue:  #233BC8
// Light Blue: #DCE6FF
// Soft Blue:  #EAF0FF
// Cream:      #FFF9F3
// White:      #FFFFFF
//
// Pink, purple, gold and unrelated decorative
// colours have been removed.
// =========================================================

const navigationButtonClass =
  "flex h-10 w-10 items-center justify-center " +
  "rounded-full border border-white/80 " +
  "bg-white/95 text-[#17265B] " +
  "shadow-[0_5px_20px_rgba(23,38,91,0.18)] " +
  "backdrop-blur-md " +
  "transition duration-300 " +
  "hover:bg-[#3654FF] hover:text-white " +
  "motion-safe:hover:scale-110 " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF] " +
  "focus-visible:ring-offset-2 " +
  "sm:h-12 sm:w-12";

const controlButtonClass =
  "inline-flex items-center justify-center gap-2 " +
  "rounded-full border border-[#E5EAF5] bg-white " +
  "px-4 py-2.5 text-xs font-semibold text-[#17265B] " +
  "shadow-sm transition duration-300 " +
  "hover:border-[#3654FF] hover:bg-[#EDF1FF] " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF]";

const promotionalButtonClass =
  "group inline-flex w-full items-center " +
  "justify-center gap-3 rounded-full " +
  "bg-gradient-to-r from-[#3654FF] to-[#233BC8] " +
  "px-7 py-4 text-sm font-bold text-white " +
  "shadow-[0_8px_22px_rgba(54,84,255,0.25)] " +
  "transition duration-300 " +
  "hover:from-[#2845E5] hover:to-[#17265B] " +
  "hover:shadow-[0_12px_28px_rgba(54,84,255,0.35)] " +
  "motion-safe:hover:-translate-y-0.5 " +
  "focus-visible:outline-none " +
  "focus-visible:ring-2 focus-visible:ring-[#3654FF] " +
  "focus-visible:ring-offset-2 sm:w-auto";

// =========================================================
// EXISTING GET UNIQUE BANNER IMAGE KEY
//
// Includes image URL version.
// =========================================================

function getImageKey(banner) {

  return `${banner.id}-${banner.imageUrl}`;
}

// =========================================================
// EXISTING CHECK REDUCED MOTION PREFERENCE
// =========================================================

function prefersReducedMotion() {

  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return false;
  }

  return window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
}

// =========================================================
// UPDATED DECORATIVE PROMOTIONAL BACKGROUND
//
// All decorative colours now follow the
// Seventeen Ice Cream blue-and-cream theme.
//
// No hardcoded promotional records or prices.
//
// Pointer events are disabled so decorations
// do not interfere with carousel controls.
// =========================================================

function PromotionalDecorations() {

  return (

    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >

      {/* SOFT BLUE BACKGROUND */}

      <div className="absolute -left-28 -top-28 h-80 w-80 rounded-full bg-[#DCE6FF]/60 blur-3xl" />

      {/* LIGHT BLUE BACKGROUND */}

      <div className="absolute -right-24 top-10 h-80 w-80 rounded-full bg-[#DCE6FF]/80 blur-3xl" />

      {/* SOFT CREAM BACKGROUND */}

      <div className="absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-[#FFF9F3]/70 blur-3xl" />

      {/* DECORATIVE ICE CREAM */}

      <div className="absolute left-[4%] top-24 hidden h-24 w-24 -rotate-12 items-center justify-center rounded-[28px] border border-white/80 bg-white/70 shadow-sm backdrop-blur-sm lg:flex">

        <IceCreamCone
          size={46}
          strokeWidth={1.5}
          className="text-[#3654FF]"
        />

      </div>

      {/* DECORATIVE GIFT */}

      <div className="absolute right-[5%] top-20 hidden h-20 w-20 rotate-12 items-center justify-center rounded-[24px] border border-white/80 bg-white/70 shadow-sm backdrop-blur-sm lg:flex">

        <Gift
          size={38}
          strokeWidth={1.5}
          className="text-[#8096FF]"
        />

      </div>

      {/* DECORATIVE SPARKLES */}

      <Sparkles
        size={28}
        strokeWidth={1.5}
        className="absolute left-[19%] top-16 hidden text-[#8096FF] md:block"
      />

      <Sparkles
        size={32}
        strokeWidth={1.5}
        className="absolute right-[18%] top-40 hidden text-[#8CA3FF] md:block"
      />

      {/* DECORATIVE STARS */}

      <Star
        size={20}
        strokeWidth={1.5}
        className="absolute left-[8%] top-64 hidden rotate-12 text-[#3654FF]/60 lg:block"
      />

      <Star
        size={16}
        strokeWidth={1.5}
        className="absolute right-[10%] top-64 hidden -rotate-12 text-[#8096FF] lg:block"
      />

      {/* DECORATIVE HEARTS */}

      <Heart
        size={24}
        strokeWidth={1.5}
        className="absolute bottom-16 left-[5%] hidden -rotate-12 text-[#8096FF] lg:block"
      />

      <IceCreamCone
        size={35}
        strokeWidth={1.4}
        className="absolute bottom-12 right-[5%] hidden rotate-12 text-[#90A5FF] lg:block"
      />

      {/* SMALL DECORATIVE DOTS */}

      <div className="absolute left-[12%] top-12 h-2.5 w-2.5 rounded-full bg-[#A8B8FF]/70" />

      <div className="absolute right-[14%] top-14 h-3 w-3 rounded-full bg-[#90A5FF]/50" />

      <div className="absolute bottom-24 left-[18%] h-3 w-3 rounded-full bg-[#DCE6FF]/90" />

      <div className="absolute bottom-16 right-[17%] h-2 w-2 rounded-full bg-[#A8B8FF]/70" />

    </div>

  );
}

// =========================================================
// UPDATED PROMOTIONAL SECTION HEADER
//
// Preserves the existing creative heading.
//
// All decorative accents now use brand colours.
//
// Only displayed when published banners exist.
// =========================================================

function PromotionalHeader() {

  return (

    <div className="relative z-10 mx-auto max-w-4xl px-4 text-center sm:px-6">

      {/* SEASONAL SPECIALS LABEL */}

      <div className="inline-flex items-center gap-2 rounded-full border border-[#DCE4FF] bg-white/90 px-5 py-2.5 shadow-sm backdrop-blur-sm">

        <Sparkles
          size={16}
          strokeWidth={2}
          className="text-[#3654FF]"
        />

        <span className="text-[10px] font-extrabold uppercase tracking-[0.24em] text-[#3654FF] sm:text-xs">

          Seasonal Specials

        </span>

        <Sparkles
          size={16}
          strokeWidth={2}
          className="text-[#8298FF]"
        />

      </div>

      {/* MAIN PROMOTIONAL HEADING */}

      <h2 className="mt-6 font-serif text-4xl leading-tight text-[#17265B] sm:text-5xl lg:text-6xl">

        Promotional{" "}

        <span className="relative inline-block text-[#3654FF]">

          Offers

          <span
            aria-hidden="true"
            className="absolute -bottom-2 left-0 h-1.5 w-full rounded-full bg-gradient-to-r from-[#3654FF] via-[#8096FF] to-[#DCE6FF]"
          />

        </span>

      </h2>

      {/* CREATIVE SUBHEADING */}

      <p className="mt-6 font-serif text-xl italic leading-relaxed text-[#3654FF] sm:text-2xl">

        More sweetness. More reasons to smile.

      </p>

      {/* SECTION DESCRIPTION */}

      <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-[#71809C] sm:text-base">

        Discover our latest seasonal offers,
        exciting promotions and special treats
        from Seventeen Ice Cream.

      </p>

      {/* BRAND-COLOURED DECORATIVE DIVIDER */}

      <div
        aria-hidden="true"
        className="mx-auto mt-7 flex max-w-xs items-center justify-center gap-3"
      >

        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#A8B8FF]" />

        <Heart
          size={14}
          className="fill-[#DCE6FF] text-[#8096FF]"
        />

        <IceCreamCone
          size={23}
          strokeWidth={1.8}
          className="text-[#3654FF]"
        />

        <Heart
          size={14}
          className="fill-[#DCE6FF] text-[#8096FF]"
        />

        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#A8B8FF]" />

      </div>

    </div>

  );
}

// =========================================================
// MAIN HOMEPAGE BANNER CAROUSEL
//
// Existing optional props:
//
// className
// autoPlay
// showDetails
// showControls
//
// Home.jsx controls the position of this section.
//
// The complete promotional section automatically
// hides when no usable published banners exist.
//
// Existing functionality remains unchanged.
// =========================================================

export default function HomepageBannerCarousel({

  className = "",

  autoPlay = true,

  showDetails = true,

  showControls = true,

}) {

  // =======================================================
  // EXISTING COMPONENT STATE
  // =======================================================

  const [banners, setBanners] =
    useState([]);

  const [selectedId, setSelectedId] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [failedImages, setFailedImages] =
    useState(() => new Set());

  const [hovered, setHovered] =
    useState(false);

  const [focusWithin, setFocusWithin] =
    useState(false);

  const [touching, setTouching] =
    useState(false);

  const [playPreference, setPlayPreference] =
    useState(null);

  const [reducedMotion, setReducedMotion] =
    useState(prefersReducedMotion);

  const [pageVisible, setPageVisible] =
    useState(
      () =>
        typeof document === "undefined" ||
        !document.hidden
    );

  // Periodically re-evaluate publication dates.

  const [, setDateCheck] =
    useState(0);

  // =======================================================
  // EXISTING REQUEST AND COMPONENT REFERENCES
  // =======================================================

  const mountedRef =
    useRef(false);

  const requestRef =
    useRef(null);

  const touchStartRef =
    useRef(null);

  // =======================================================
  // EXISTING LOAD CURRENTLY PUBLISHED BANNERS
  //
  // Backend remains authoritative.
  //
  // No hardcoded promotional records.
  // No authentication token required.
  // =======================================================

  const loadBanners =
    useCallback(async () => {

      if (
        !mountedRef.current ||
        requestRef.current
      ) {
        return;
      }

      const controller =
        new AbortController();

      requestRef.current =
        controller;

      let timedOut = false;

      const timeout =
        window.setTimeout(() => {

          timedOut = true;

          controller.abort();

        }, REQUEST_TIMEOUT);

      try {

        const result =
          await getActiveBanners({

            signal: controller.signal,
          });

        // Ignore obsolete requests.

        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          requestRef.current !== controller
        ) {
          return;
        }

        if (!Array.isArray(result)) {

          throw new Error(
            "Invalid homepage banner response."
          );
        }

        // Additional publication validation.

        const publishedBanners =
          filterCurrentlyPublishedBanners(
            result
          );

        // Preserve backend display ordering.
        // Prevent duplicate carousel slides.

        const seenIds =
          new Set();

        const availableBanners =
          publishedBanners.filter((banner) => {

            if (
              !banner ||
              banner.id == null ||
              !banner.imageUrl
            ) {
              return false;
            }

            const id =
              String(banner.id);

            if (seenIds.has(id)) {

              return false;
            }

            seenIds.add(id);

            return true;
          });

        setBanners(
          availableBanners
        );

        // Retry failed images after a
        // successful server refresh.

        setFailedImages(
          new Set()
        );

        // Preserve currently selected banner.

        setSelectedId((previousId) => {

          const stillExists =
            availableBanners.some(
              (banner) =>
                String(banner.id) ===
                String(previousId)
            );

          return stillExists

            ? previousId

            : availableBanners[0]?.id ?? null;
        });

      } catch (error) {

        if (
          !mountedRef.current ||
          requestRef.current !== controller
        ) {
          return;
        }

        if (
          controller.signal.aborted &&
          !timedOut
        ) {
          return;
        }

        // Hide promotional section if publication
        // status can no longer be verified.

        setBanners([]);

        setSelectedId(null);

        setFailedImages(
          new Set()
        );

        if (import.meta.env.DEV) {

          console.warn(

            "Unable to load homepage offer banners:",

            timedOut
              ? "Request timed out."
              : error?.message || error
          );
        }

      } finally {

        window.clearTimeout(timeout);

        if (
          requestRef.current === controller
        ) {

          requestRef.current = null;

          if (mountedRef.current) {

            setLoading(false);
          }
        }
      }

    }, []);

  // =======================================================
  // EXISTING INITIAL LOAD AND SERVER REFRESH
  //
  // Automatic refresh every 30 seconds.
  //
  // Refresh when browser tab becomes visible.
  //
  // Refresh when internet connection returns.
  // =======================================================

  useEffect(() => {

    mountedRef.current = true;

    loadBanners();

    const refreshInterval =
      window.setInterval(() => {

        if (!document.hidden) {

          loadBanners();
        }

      }, BANNER_REFRESH_INTERVAL);

    function handleVisibilityChange() {

      const visible =
        !document.hidden;

      setPageVisible(visible);

      if (visible) {

        setDateCheck(
          (previous) => previous + 1
        );

        loadBanners();
      }
    }

    function handleOnline() {

      if (!document.hidden) {

        loadBanners();
      }
    }

    document.addEventListener(

      "visibilitychange",

      handleVisibilityChange
    );

    window.addEventListener(

      "online",

      handleOnline
    );

    return () => {

      mountedRef.current = false;

      window.clearInterval(
        refreshInterval
      );

      document.removeEventListener(

        "visibilitychange",

        handleVisibilityChange
      );

      window.removeEventListener(

        "online",

        handleOnline
      );

      const controller =
        requestRef.current;

      requestRef.current = null;

      controller?.abort();
    };

  }, [loadBanners]);

  // =======================================================
  // EXISTING PERIODIC PROMOTIONAL DATE VALIDATION
  //
  // Uses Asia/Colombo calendar date through
  // publicBannerApi.js.
  // =======================================================

  useEffect(() => {

    const interval =
      window.setInterval(() => {

        if (!document.hidden) {

          setDateCheck(
            (previous) => previous + 1
          );
        }

      }, 5000);

    return () => {

      window.clearInterval(interval);
    };

  }, []);

  // =======================================================
  // EXISTING REDUCED MOTION PREFERENCES
  // =======================================================

  useEffect(() => {

    if (
      typeof window.matchMedia !== "function"
    ) {
      return;
    }

    const mediaQuery =
      window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      );

    function handleMotionChange(event) {

      setReducedMotion(
        event.matches
      );

      setPlayPreference(null);
    }

    setReducedMotion(
      mediaQuery.matches
    );

    if (mediaQuery.addEventListener) {

      mediaQuery.addEventListener(

        "change",

        handleMotionChange
      );

      return () => {

        mediaQuery.removeEventListener(

          "change",

          handleMotionChange
        );
      };
    }

    // Compatibility with older browsers.

    if (mediaQuery.addListener) {

      mediaQuery.addListener(
        handleMotionChange
      );

      return () => {

        mediaQuery.removeListener(
          handleMotionChange
        );
      };
    }

  }, []);

  // =======================================================
  // EXISTING FILTER CURRENTLY USABLE BANNERS
  //
  // Excludes inactive, scheduled, expired,
  // removed and failed-image banners.
  // =======================================================

  const visibleBanners =
    filterCurrentlyPublishedBanners(
      banners
    ).filter(
      (banner) =>
        !failedImages.has(
          getImageKey(banner)
        )
    );

  const bannerCount =
    visibleBanners.length;

  const hasMultipleBanners =
    bannerCount > 1;

  // =======================================================
  // EXISTING SELECT CURRENT BANNER
  // =======================================================

  const selectedIndex =
    visibleBanners.findIndex(
      (banner) =>
        String(banner.id) ===
        String(selectedId)
    );

  const currentIndex =
    selectedIndex >= 0
      ? selectedIndex
      : 0;

  const currentBanner =
    visibleBanners[currentIndex] ||
    null;

  const currentBannerId =
    currentBanner?.id ?? null;

  // =======================================================
  // EXISTING KEEP SELECTED BANNER VALID
  // =======================================================

  useEffect(() => {

    if (currentBannerId == null) {

      if (selectedId !== null) {

        setSelectedId(null);
      }

      return;
    }

    if (
      String(selectedId) !==
      String(currentBannerId)
    ) {

      setSelectedId(
        currentBannerId
      );
    }

  }, [

    currentBannerId,

    selectedId,
  ]);

  // =======================================================
  // EXISTING AUTOMATIC SLIDING SETTINGS
  //
  // Pause automatic sliding when:
  //
  // - Hovering over the carousel.
  // - Focusing on carousel controls.
  // - Touching the carousel.
  // - Browser tab is hidden.
  //
  // Reduced-motion preferences are respected.
  // =======================================================

  const playbackRequested =

    autoPlay &&

    (
      playPreference ??
      !reducedMotion
    );

  const autoSliding =

    playbackRequested &&

    hasMultipleBanners &&

    pageVisible &&

    !hovered &&

    !focusWithin &&

    !touching;

  // =======================================================
  // EXISTING NEXT BANNER
  // =======================================================

  function nextBanner() {

    if (!hasMultipleBanners) {
      return;
    }

    const nextIndex =
      (
        currentIndex + 1
      ) % bannerCount;

    setSelectedId(
      visibleBanners[nextIndex].id
    );
  }

  // =======================================================
  // EXISTING PREVIOUS BANNER
  // =======================================================

  function previousBanner() {

    if (!hasMultipleBanners) {
      return;
    }

    const previousIndex =
      (
        currentIndex -
        1 +
        bannerCount
      ) % bannerCount;

    setSelectedId(
      visibleBanners[previousIndex].id
    );
  }

  // =======================================================
  // EXISTING AUTOMATIC SLIDE TIMER
  //
  // Changes banners every five seconds.
  //
  // Timer restarts after manual navigation.
  // =======================================================

  const nextBannerId =
    hasMultipleBanners

      ? visibleBanners[
          (currentIndex + 1) % bannerCount
        ]?.id

      : null;

  useEffect(() => {

    if (
      !autoSliding ||
      nextBannerId == null
    ) {
      return;
    }

    const timer =
      window.setTimeout(() => {

        setSelectedId(
          nextBannerId
        );

      }, BANNER_SLIDE_INTERVAL);

    return () => {

      window.clearTimeout(timer);
    };

  }, [

    autoSliding,

    currentBannerId,

    nextBannerId,
  ]);

  // =======================================================
  // EXISTING MANUAL PLAY AND PAUSE
  // =======================================================

  function togglePlayback() {

    setPlayPreference(
      !playbackRequested
    );
  }

  // =======================================================
  // EXISTING HANDLE BROKEN BANNER IMAGE
  //
  // Failed images are skipped.
  //
  // If all images fail, the entire promotional
  // section is automatically hidden.
  // =======================================================

  function handleImageError(banner) {

    const imageKey =
      getImageKey(banner);

    setFailedImages((previous) => {

      if (previous.has(imageKey)) {

        return previous;
      }

      const updated =
        new Set(previous);

      updated.add(imageKey);

      return updated;
    });
  }

  // =======================================================
  // EXISTING KEYBOARD NAVIGATION
  //
  // Left Arrow  = Previous banner
  // Right Arrow = Next banner
  // Home        = First banner
  // End         = Last banner
  // =======================================================

  function handleKeyDown(event) {

    if (
      !hasMultipleBanners ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }

    switch (event.key) {

      case "ArrowLeft":

        event.preventDefault();

        previousBanner();

        break;

      case "ArrowRight":

        event.preventDefault();

        nextBanner();

        break;

      case "Home":

        event.preventDefault();

        setSelectedId(
          visibleBanners[0].id
        );

        break;

      case "End":

        event.preventDefault();

        setSelectedId(
          visibleBanners[
            bannerCount - 1
          ].id
        );

        break;

      default:

        break;
    }
  }

  // =======================================================
  // EXISTING MOBILE TOUCH AND SWIPE NAVIGATION
  //
  // Swipe left  = Next banner
  // Swipe right = Previous banner
  //
  // Vertical scrolling remains available.
  // =======================================================

  function handleTouchStart(event) {

    if (
      !hasMultipleBanners ||
      event.touches.length !== 1
    ) {

      touchStartRef.current = null;

      return;
    }

    // Do not start a swipe from a button or link.

    if (
      event.target.closest?.(
        "button, a"
      )
    ) {

      touchStartRef.current = null;

      return;
    }

    const touch =
      event.touches[0];

    touchStartRef.current = {

      x: touch.clientX,

      y: touch.clientY,
    };

    setTouching(true);
  }

  function handleTouchEnd(event) {

    const start =
      touchStartRef.current;

    touchStartRef.current = null;

    setTouching(false);

    if (
      !start ||
      !hasMultipleBanners ||
      !event.changedTouches.length
    ) {
      return;
    }

    const touch =
      event.changedTouches[0];

    const horizontalDistance =
      touch.clientX - start.x;

    const verticalDistance =
      touch.clientY - start.y;

    // Ignore vertical scrolling gestures.

    if (
      Math.abs(horizontalDistance) <=
      Math.abs(verticalDistance)
    ) {
      return;
    }

    if (
      Math.abs(horizontalDistance) <
      SWIPE_THRESHOLD
    ) {
      return;
    }

    if (horizontalDistance < 0) {

      nextBanner();

    } else {

      previousBanner();
    }
  }

  function handleTouchCancel() {

    touchStartRef.current = null;

    setTouching(false);
  }

  // =======================================================
  // EXISTING RESET INTERACTION STATES
  // =======================================================

  useEffect(() => {

    if (bannerCount === 0) {

      setHovered(false);

      setFocusWithin(false);

      setTouching(false);

      touchStartRef.current = null;
    }

  }, [bannerCount]);

  // =======================================================
  // EXISTING HIDE ENTIRE PROMOTIONAL SECTION
  //
  // Includes the heading, decorative background,
  // banner card and controls.
  //
  // No empty promotional section is displayed.
  //
  // All hooks remain above this condition.
  // =======================================================

  if (
    loading ||
    bannerCount === 0 ||
    !currentBanner
  ) {
    return null;
  }

  // =======================================================
  // EXISTING CURRENT BANNER INFORMATION
  // =======================================================

  const title =
    currentBanner.title ||
    "Seventeen Ice Cream Offer";

  const description =
    currentBanner.description || "";

  const altText =
    currentBanner.altText ||
    title;

  const dateRange =
    formatBannerDateRange(
      currentBanner
    );

  // =======================================================
  // EXISTING OPTIONAL PROMOTIONAL BUTTON
  //
  // Only safe internal website links are allowed.
  // =======================================================

  const hasButton =

    typeof currentBanner.buttonText === "string" &&

    Boolean(
      currentBanner.buttonText.trim()
    ) &&

    isSafeBannerLink(
      currentBanner.buttonLink
    );

  const showInformation =

    showDetails &&

    Boolean(

      title ||

      description ||

      dateRange ||

      hasButton
    );

  // =======================================================
  // UPDATED MAIN CAROUSEL RENDER
  //
  // Existing creative layout is preserved.
  //
  // Backgrounds, decorations, gradients and
  // icons now use the brand colour palette.
  //
  // Existing promotional functionality is
  // preserved.
  // =======================================================

  return (

    <section

      aria-label="Seventeen Ice Cream promotional offers"

      aria-roledescription="carousel"

      onMouseEnter={() =>
        setHovered(true)
      }

      onMouseLeave={() =>
        setHovered(false)
      }

      onFocusCapture={() =>
        setFocusWithin(true)
      }

      onBlurCapture={(event) => {

        if (
          !event.currentTarget.contains(
            event.relatedTarget
          )
        ) {

          setFocusWithin(false);
        }
      }}

      onKeyDown={handleKeyDown}

      className={`relative isolate w-full overflow-hidden border-y border-[#E5EAF5] bg-gradient-to-br from-[#EAF0FF] via-[#FFF9F3] to-[#DCE6FF] py-14 text-[#17265B] sm:py-16 lg:py-20 ${className}`}

    >

      {/* =============================================== */}
      {/* UPDATED BRAND-COLOURED DECORATIVE BACKGROUND */}
      {/* =============================================== */}

      <PromotionalDecorations />

      {/* =============================================== */}
      {/* UPDATED CREATIVE SECTION HEADER */}
      {/* =============================================== */}

      <PromotionalHeader />

      {/* =============================================== */}
      {/* EXISTING MAIN CAROUSEL CONTAINER */}
      {/* =============================================== */}

      <div className="relative z-10 mx-auto mt-9 max-w-7xl px-4 sm:mt-12 sm:px-6 lg:px-10">

        {/* ============================================= */}
        {/* EXISTING DECORATIVE OUTER CARD BORDER */}
        {/* ============================================= */}

        <div className="rounded-[28px] border border-white/90 bg-white/55 p-1.5 shadow-[0_20px_70px_rgba(23,38,91,0.10)] backdrop-blur-sm sm:rounded-[34px] sm:p-2.5">

          {/* =========================================== */}
          {/* EXISTING MAIN BANNER CARD */}
          {/* =========================================== */}

          <div className="overflow-hidden rounded-[23px] border border-[#E5EAF5] bg-white sm:rounded-[26px]">

            {/* ========================================= */}
            {/* UPDATED BANNER TOP BAR */}
            {/* ========================================= */}

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF5] bg-white px-4 py-3.5 sm:px-6">

              <div className="flex items-center gap-2.5">

                {/* BRAND-COLOURED GIFT ICON */}

                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF0FF]">

                  <Gift
                    size={19}
                    strokeWidth={1.8}
                    className="text-[#3654FF]"
                  />

                </div>

                <div>

                  <p className="text-xs font-extrabold text-[#17265B] sm:text-sm">

                    Sweet Deals & Special Treats

                  </p>

                  <p className="mt-0.5 hidden text-[10px] text-[#71809C] sm:block">

                    From Seventeen Ice Cream

                  </p>

                </div>

              </div>

              {/* UPDATED AVAILABLE NOW INDICATOR */}

              <div className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#DCE4FF] bg-[#EDF1FF] px-3 py-1.5 text-[10px] font-bold text-[#3654FF] sm:text-xs">

                <span className="h-2 w-2 rounded-full bg-[#3654FF]" />

                Available Now

              </div>

            </div>

            {/* =========================================
                UPDATED BANNER IMAGE AREA

                Existing 8:3 aspect ratio preserved.

                object-contain prevents uploaded
                promotional artwork from being cropped.

                Original administrator-uploaded
                banner images remain unchanged.
                ========================================= */}

            <div

              className="relative touch-pan-y overflow-hidden bg-gradient-to-br from-[#EAF0FF] via-[#EDF1FF] to-[#DCE6FF]"

              onTouchStart={handleTouchStart}

              onTouchEnd={handleTouchEnd}

              onTouchCancel={handleTouchCancel}

            >

              {/* CURRENT PROMOTIONAL IMAGE */}

              <div

                role="group"

                aria-roledescription="slide"

                aria-label={`${currentIndex + 1} of ${bannerCount}: ${title}`}

                aria-live={
                  autoSliding
                    ? "off"
                    : "polite"
                }

                className="relative flex aspect-[8/3] w-full items-center justify-center"

              >

                <img

                  key={getImageKey(currentBanner)}

                  src={currentBanner.imageUrl}

                  alt={altText}

                  onError={() =>
                    handleImageError(
                      currentBanner
                    )
                  }

                  loading="eager"

                  decoding="async"

                  draggable={false}

                  className="absolute inset-0 h-full w-full select-none object-contain"

                />

              </div>

              {/* ======================================= */}
              {/* EXISTING PREVIOUS BUTTON */}
              {/* ======================================= */}

              {showControls &&
                hasMultipleBanners && (

                <button
                  type="button"
                  onClick={previousBanner}
                  aria-label="Previous promotional banner"
                  title="Previous banner"
                  className={`${navigationButtonClass} absolute left-2 top-1/2 z-20 -translate-y-1/2 sm:left-5`}
                >

                  <ChevronLeft

                    size={24}

                    strokeWidth={2.4}

                  />

                </button>

              )}

              {/* ======================================= */}
              {/* EXISTING NEXT BUTTON */}
              {/* ======================================= */}

              {showControls &&
                hasMultipleBanners && (

                <button
                  type="button"
                  onClick={nextBanner}
                  aria-label="Next promotional banner"
                  title="Next banner"
                  className={`${navigationButtonClass} absolute right-2 top-1/2 z-20 -translate-y-1/2 sm:right-5`}
                >

                  <ChevronRight

                    size={24}

                    strokeWidth={2.4}

                  />

                </button>

              )}

              {/* ======================================= */}
              {/* EXISTING BANNER COUNTER */}
              {/* ======================================= */}

              {showControls &&
                hasMultipleBanners && (

                <div className="absolute bottom-2 right-2 z-20 rounded-full border border-white/50 bg-[#17265B]/80 px-3.5 py-2 text-[10px] font-bold text-white shadow-sm backdrop-blur-md sm:bottom-4 sm:right-5 sm:text-xs">

                  {String(
                    currentIndex + 1
                  ).padStart(2, "0")}

                  <span className="mx-1.5 text-white/60">

                    /

                  </span>

                  {String(
                    bannerCount
                  ).padStart(2, "0")}

                </div>

              )}

            </div>

            {/* =========================================
                UPDATED DECORATIVE COLOUR STRIP

                Previous pink and golden gradient
                replaced with a blue-only gradient.
                ========================================= */}

            <div
              aria-hidden="true"
              className="h-1.5 bg-gradient-to-r from-[#17265B] via-[#3654FF] to-[#A8B8FF]"
            />

            {/* =========================================
                UPDATED PROMOTIONAL INFORMATION

                All offer-specific content comes
                directly from the administrator.

                No hardcoded offer title,
                promotional discount or price.
                ========================================= */}

            {showInformation && (

              <div className="relative overflow-hidden bg-gradient-to-br from-white via-white to-[#F5F7FF] px-5 py-6 sm:px-8 sm:py-8 lg:px-10">

                {/* DECORATIVE INFORMATION BACKGROUND */}

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-20 -right-20 h-48 w-48 rounded-full bg-[#DCE6FF]/50 blur-2xl"
                />

                <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">

                  {/* BANNER DETAILS */}

                  <div className="min-w-0 flex-1">

                    {/* UPDATED BRAND LABEL */}

                    <div className="inline-flex items-center gap-2">

                      <Sparkles
                        size={15}
                        strokeWidth={2}
                        className="text-[#3654FF]"
                      />

                      <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#3654FF] sm:text-xs">

                        Seventeen Ice Cream

                      </p>

                    </div>

                    {/* ADMIN-MANAGED BANNER TITLE */}

                    <h3 className="mt-3 break-words font-serif text-2xl leading-tight text-[#17265B] sm:text-3xl lg:text-4xl">

                      {title}

                    </h3>

                    {/* ADMIN-MANAGED DESCRIPTION */}

                    {description && (

                      <p className="mt-3 max-w-3xl whitespace-pre-wrap break-words text-sm leading-7 text-[#71809C] sm:text-base">

                        {description}

                      </p>

                    )}

                    {/* ================================= */}
                    {/* EXISTING PROMOTIONAL DATE RANGE */}
                    {/* ================================= */}

                    {dateRange && (

                      <div className="mt-5 inline-flex max-w-full items-center gap-3 rounded-2xl border border-[#E3E8FF] bg-[#F3F5FF] py-2.5 pl-2.5 pr-4">

                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white shadow-sm">

                          <CalendarDays

                            size={19}

                            strokeWidth={1.8}

                            className="text-[#3654FF]"

                          />

                        </div>

                        <div className="min-w-0">

                          <p className="text-[9px] font-bold uppercase tracking-[0.15em] text-[#71809C]">

                            Offer Period

                          </p>

                          <p className="mt-1 break-words text-xs font-bold text-[#17265B] sm:text-sm">

                            {dateRange}

                          </p>

                        </div>

                      </div>

                    )}

                  </div>

                  {/* =================================== */}
                  {/* UPDATED PROMOTIONAL ACTION BUTTON */}
                  {/* =================================== */}

                  {hasButton && (

                    <div className="shrink-0 md:max-w-[45%]">

                      <a

                        href={currentBanner.buttonLink}

                        className={promotionalButtonClass}

                      >

                        <span className="break-words">

                          {currentBanner.buttonText}

                        </span>

                        <ArrowRight

                          size={19}

                          strokeWidth={2.2}

                          className="shrink-0 transition-transform duration-300 motion-safe:group-hover:translate-x-1"

                        />

                      </a>

                    </div>

                  )}

                </div>

              </div>

            )}

            {/* =========================================
                EXISTING OPTIONAL BUTTON WITHOUT DETAILS

                Remains available when:

                showDetails={false}
                ========================================= */}

            {!showDetails && hasButton && (

              <div className="flex justify-center border-t border-[#E5EAF5] bg-gradient-to-r from-[#FFF9F3] to-[#EDF1FF] px-5 py-5 sm:justify-end sm:px-8">

                <a

                  href={currentBanner.buttonLink}

                  className={promotionalButtonClass}

                >

                  {currentBanner.buttonText}

                  <ArrowRight

                    size={18}

                    className="shrink-0 transition-transform motion-safe:group-hover:translate-x-1"

                  />

                </a>

              </div>

            )}

            {/* =========================================
                EXISTING CAROUSEL PAGINATION
                AND PLAYBACK CONTROLS

                Hidden when only one banner exists.
                ========================================= */}

            {hasMultipleBanners &&
              (showControls || autoPlay) && (

              <div className="border-t border-[#E5EAF5] bg-white px-4 py-4 sm:px-6 lg:px-8">

                <div className="flex flex-wrap items-center justify-center gap-4 sm:justify-between">

                  {/* CURRENT SLIDE INFORMATION */}

                  {showControls && (

                    <div className="hidden items-center gap-2 sm:flex">

                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#EDF1FF]">

                        <Gift

                          size={17}

                          className="text-[#3654FF]"

                        />

                      </div>

                      <div>

                        <p className="text-xs font-bold text-[#17265B]">

                          Offer {currentIndex + 1}

                          {" of "}

                          {bannerCount}

                        </p>

                        <p className="mt-0.5 text-[10px] text-[#71809C]">

                          Explore our promotions

                        </p>

                      </div>

                    </div>

                  )}

                  {/* =================================== */}
                  {/* UPDATED PAGINATION INDICATORS */}
                  {/* =================================== */}

                  {showControls && (

                    <div

                      role="group"

                      aria-label="Select promotional banner"

                      className="flex flex-wrap items-center justify-center gap-1.5"

                    >

                      {visibleBanners.map(
                        (banner, index) => {

                          const isCurrent =
                            index === currentIndex;

                          return (

                            <button

                              key={banner.id}

                              type="button"

                              onClick={() =>
                                setSelectedId(
                                  banner.id
                                )
                              }

                              aria-label={`Show offer ${index + 1}: ${banner.title}`}

                              aria-current={
                                isCurrent
                                  ? "true"
                                  : undefined
                              }

                              title={
                                banner.title
                              }

                              className="flex h-9 min-w-[30px] items-center justify-center rounded-full px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3654FF]"

                            >

                              <span

                                className={`block h-2.5 rounded-full motion-safe:transition-all motion-safe:duration-300 ${

                                  isCurrent

                                    ? "w-9 bg-gradient-to-r from-[#3654FF] to-[#233BC8] shadow-[0_2px_8px_rgba(54,84,255,0.30)]"

                                    : "w-2.5 bg-[#D7DEEF] hover:bg-[#90A5FF]"
                                }`}

                              />

                            </button>

                          );
                        }
                      )}

                    </div>

                  )}

                  {/* =================================== */}
                  {/* EXISTING PLAY / PAUSE BUTTON */}
                  {/* =================================== */}

                  {autoPlay && (

                    <button

                      type="button"

                      onClick={togglePlayback}

                      aria-label={

                        playbackRequested

                          ? "Pause automatic banner rotation"

                          : "Play automatic banner rotation"
                      }

                      title={

                        playbackRequested

                          ? "Pause slideshow"

                          : "Play slideshow"
                      }

                      className={
                        controlButtonClass
                      }

                    >

                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#EDF1FF]">

                        {playbackRequested ? (

                          <Pause

                            size={13}

                            className="text-[#3654FF]"

                          />

                        ) : (

                          <Play

                            size={13}

                            className="text-[#3654FF]"

                          />

                        )}

                      </span>

                      <span>

                        {playbackRequested

                          ? "Pause"

                          : "Play"}

                      </span>

                    </button>

                  )}

                </div>

              </div>

            )}

          </div>

        </div>

        {/* =============================================
            UPDATED PROMOTIONAL SECTION FOOTER

            All decorative icons now follow
            the blue-and-cream brand palette.

            General brand message only.

            Does not advertise an unverified discount
            or modify any existing selling price.
            ============================================= */}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-xs font-medium text-[#71809C] sm:mt-10 sm:text-sm">

          {/* MADE WITH LOVE */}

          <div className="inline-flex items-center gap-2">

            <Heart

              size={16}

              strokeWidth={1.8}

              className="text-[#3654FF]"

            />

            Made with love

          </div>

          <span
            aria-hidden="true"
            className="hidden h-1.5 w-1.5 rounded-full bg-[#A8B8FF] sm:block"
          />

          {/* HAPPINESS IN EVERY SCOOP */}

          <div className="inline-flex items-center gap-2">

            <IceCreamCone

              size={19}

              strokeWidth={1.8}

              className="text-[#3654FF]"

            />

            Happiness in every scoop

          </div>

          <span
            aria-hidden="true"
            className="hidden h-1.5 w-1.5 rounded-full bg-[#A8B8FF] sm:block"
          />

          {/* SPECIAL SEASONAL TREATS */}

          <div className="inline-flex items-center gap-2">

            <Gift

              size={17}

              strokeWidth={1.8}

              className="text-[#3654FF]"

            />

            Special seasonal treats

          </div>

        </div>

      </div>

    </section>

  );
}