import {
    Truck,
    Radio,
    Clock3,
    WifiOff,
    MapPinOff,
    Navigation,
    MapPinned,
    CirclePause,
    Info,
  } from "lucide-react";
  
  // =====================================================
  // THEME
  // =====================================================
  
  const CARD_CLASS =
    "rounded-[22px] border border-[#E5EAF5] " +
    "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  // =====================================================
  // FORMAT SUMMARY COUNT
  //
  // Unavailable information is displayed as a dash.
  //
  // Do not display a fabricated zero when tracking
  // information has not been retrieved.
  // =====================================================
  
  function formatCount(value) {
    if (
      !Number.isSafeInteger(value) ||
      value < 0
    ) {
      return "—";
    }
  
    return value.toLocaleString("en-LK");
  }
  
  // =====================================================
  // SUMMARY CARD
  // =====================================================
  
  function SummaryCard({
    label,
    value,
    description,
    icon: Icon,
    colorClass,
    backgroundClass,
    loading,
  }) {
    return (
      <div className={`${CARD_CLASS} p-4 sm:p-5`}>
  
        <div className="flex items-start justify-between gap-3">
  
          <div className="min-w-0">
  
            <p className="text-xs font-semibold text-[#71809C]">
  
              {label}
  
            </p>
  
            {loading ? (
              <div className="mt-3 h-8 w-16 animate-pulse rounded-lg bg-gray-100" />
            ) : (
              <p className={`mt-2 text-2xl font-extrabold sm:text-3xl ${colorClass}`}>
  
                {formatCount(value)}
  
              </p>
            )}
  
          </div>
  
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${backgroundClass} ${colorClass}`}>
  
            <Icon size={22} />
  
          </div>
  
        </div>
  
        <p className="mt-3 text-[11px] leading-5 text-[#71809C]">
  
          {description}
  
        </p>
  
      </div>
    );
  }
  
  // =====================================================
  // MAIN VEHICLE TRACKING SUMMARY
  // =====================================================
  
  export default function VehicleTrackingSummary({
    summary = null,
  
    loading = false,
  
    dataReady = true,
  
    isStale = false,
  }) {
    const value = (field) =>
      dataReady
        ? summary?.[field] ?? null
        : null;
  
    const liveThreshold =
      summary?.liveThresholdSeconds ?? 60;
  
    const offlineThreshold =
      summary?.offlineThresholdSeconds ?? 180;
  
    const cards = [
      {
        label: "Total Vehicles",
  
        value: value("totalVehicles"),
  
        description:
          "All registered delivery vehicles.",
  
        icon: Truck,
  
        colorClass:
          "text-[#17265B]",
  
        backgroundClass:
          "bg-[#EDF1FF]",
      },
  
      {
        label: "Live Vehicles",
  
        value: value("liveVehicles"),
  
        description:
          `GPS updated within ${liveThreshold} seconds.`,
  
        icon: Radio,
  
        colorClass:
          "text-emerald-600",
  
        backgroundClass:
          "bg-emerald-50",
      },
  
      {
        label: "Moving Vehicles",
  
        value: value("movingVehicles"),
  
        description:
          "Significant recent GPS movement detected.",
  
        icon: Navigation,
  
        colorClass:
          "text-[#3654FF]",
  
        backgroundClass:
          "bg-[#EDF1FF]",
      },
  
      {
        label: "Delayed Vehicles",
  
        value: value("delayedVehicles"),
  
        description:
          `GPS older than ${liveThreshold}s and up to ${offlineThreshold}s.`,
  
        icon: Clock3,
  
        colorClass:
          "text-amber-600",
  
        backgroundClass:
          "bg-amber-50",
      },
  
      {
        label: "Offline Vehicles",
  
        value: value("offlineVehicles"),
  
        description:
          `No recent GPS update for over ${offlineThreshold} seconds.`,
  
        icon: WifiOff,
  
        colorClass:
          "text-slate-600",
  
        backgroundClass:
          "bg-slate-100",
      },
  
      {
        label: "No Location",
  
        value: value("noLocationVehicles"),
  
        description:
          "Valid GPS or update time unavailable.",
  
        icon: MapPinOff,
  
        colorClass:
          "text-red-600",
  
        backgroundClass:
          "bg-red-50",
      },
    ];
  
    const total =
      summary?.totalVehicles;
  
    const located =
      summary?.locatedVehicles;
  
    const coverage =
      dataReady &&
      Number.isFinite(total) &&
      Number.isFinite(located) &&
      total > 0
        ? Math.min(
            100,
            Math.max(
              0,
              (located / total) * 100
            )
          )
        : null;
  
    return (
      <div className="space-y-4">
  
        {/* MAIN SUMMARY CARDS */}
  
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
  
          {cards.map((card) => (
            <SummaryCard
              key={card.label}
              {...card}
              loading={loading}
            />
          ))}
  
        </div>
  
        {/* ADDITIONAL TRACKING SUMMARY */}
  
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
  
          {/* GPS COVERAGE */}
  
          <div className={`${CARD_CLASS} p-5`}>
  
            <div className="flex items-center gap-3">
  
              <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">
  
                <MapPinned size={21} />
  
              </div>
  
              <div>
  
                <p className="text-sm font-bold text-[#17265B]">
                  GPS Location Coverage
                </p>
  
                <p className="mt-1 text-xs text-[#71809C]">
  
                  Vehicles with recorded coordinates.
  
                </p>
  
              </div>
  
            </div>
  
            <div className="mt-5 flex items-end justify-between gap-3">
  
              <p className="text-2xl font-extrabold text-[#17265B]">
  
                {formatCount(
                  value("locatedVehicles")
                )}
  
                <span className="ml-1 text-sm font-medium text-[#71809C]">
  
                  / {formatCount(
                    value("totalVehicles")
                  )}
  
                </span>
  
              </p>
  
              <p className="text-sm font-bold text-[#3654FF]">
  
                {coverage !== null
                  ? `${coverage.toFixed(0)}%`
                  : "—"}
  
              </p>
  
            </div>
  
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#EDF1FF]">
  
              <div
                className="h-full rounded-full bg-[#3654FF] transition-all duration-500"
                style={{
                  width: `${coverage ?? 0}%`,
                }}
              />
  
            </div>
  
          </div>
  
          {/* MOVEMENT SUMMARY */}
  
          <div className={`${CARD_CLASS} p-5`}>
  
            <div className="flex items-center gap-3">
  
              <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">
  
                <Navigation size={21} />
  
              </div>
  
              <div>
  
                <p className="text-sm font-bold text-[#17265B]">
                  Vehicle Movement
                </p>
  
                <p className="mt-1 text-xs text-[#71809C]">
  
                  Based on recent GPS displacement.
  
                </p>
  
              </div>
  
            </div>
  
            <div className="mt-5 grid grid-cols-3 gap-3">
  
              <div className="rounded-xl bg-emerald-50 p-3">
  
                <Navigation
                  size={17}
                  className="mb-2 text-emerald-600"
                />
  
                <p className="text-xl font-extrabold text-emerald-700">
  
                  {formatCount(
                    value("movingVehicles")
                  )}
  
                </p>
  
                <p className="mt-1 text-[10px] font-medium text-emerald-700">
  
                  Moving
  
                </p>
  
              </div>
  
              <div className="rounded-xl bg-amber-50 p-3">
  
                <CirclePause
                  size={17}
                  className="mb-2 text-amber-600"
                />
  
                <p className="text-xl font-extrabold text-amber-700">
  
                  {formatCount(
                    value("stationaryVehicles")
                  )}
  
                </p>
  
                <p className="mt-1 text-[10px] font-medium text-amber-700">
  
                  No Significant Movement
  
                </p>
  
              </div>
  
              <div className="rounded-xl bg-slate-100 p-3">
  
                <Info
                  size={17}
                  className="mb-2 text-slate-600"
                />
  
                <p className="text-xl font-extrabold text-slate-700">
  
                  {formatCount(
                    value("unknownMovementVehicles")
                  )}
  
                </p>
  
                <p className="mt-1 text-[10px] font-medium text-slate-600">
  
                  Unknown
  
                </p>
  
              </div>
  
            </div>
  
          </div>
  
        </div>
  
        {isStale && (
          <p className="flex items-start gap-2 text-xs text-amber-700">
  
            <Info
              size={15}
              className="shrink-0"
            />
  
            Summary information is based on the last
            successfully retrieved tracking records.
  
          </p>
        )}
  
      </div>
    );
  }