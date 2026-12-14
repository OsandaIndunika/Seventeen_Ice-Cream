import {
    useMemo,
    useState,
  } from "react";
  
  import {
    Truck,
    Search,
    MapPin,
    Navigation,
    RefreshCw,
    Loader2,
    Radio,
    Clock3,
    WifiOff,
    MapPinOff,
    CirclePause,
    ChevronRight,
    X,
  } from "lucide-react";
  
  import {
    hasValidLocation,
    TRACKING_STATUS,
  } from "../services/adminVehicleTrackingApi";
  
  // =====================================================
  // THEME
  // =====================================================
  
  const CARD_CLASS =
    "rounded-[22px] border border-[#E5EAF5] " +
    "bg-white shadow-[0_8px_30px_rgba(23,38,91,0.035)]";
  
  const SMALL_BUTTON =
    "inline-flex items-center justify-center gap-1.5 " +
    "rounded-lg border border-[#E5EAF5] px-3 py-2 " +
    "text-[11px] font-bold text-[#17265B] " +
    "transition hover:bg-[#EDF1FF] " +
    "disabled:cursor-not-allowed disabled:opacity-40";
  
  // =====================================================
  // STATUS CONFIGURATION
  // =====================================================
  
  const STATUS_CONFIG = {
    LIVE: {
      label: "Live",
      icon: Radio,
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
  
    DELAYED: {
      label: "Delayed",
      icon: Clock3,
      className:
        "border-amber-200 bg-amber-50 text-amber-700",
    },
  
    OFFLINE: {
      label: "Offline",
      icon: WifiOff,
      className:
        "border-slate-200 bg-slate-100 text-slate-600",
    },
  
    NO_LOCATION: {
      label: "No Location",
      icon: MapPinOff,
      className:
        "border-red-200 bg-red-50 text-red-700",
    },
  };
  
  const STATUS_PRIORITY = {
    LIVE: 0,
    DELAYED: 1,
    OFFLINE: 2,
    NO_LOCATION: 3,
  };
  
  // =====================================================
  // FORMATTERS
  // =====================================================
  
  function formatAge(seconds) {
    if (
      typeof seconds !== "number" ||
      !Number.isFinite(seconds) ||
      seconds < 0
    ) {
      return "—";
    }
  
    if (seconds < 60) {
      return `${Math.floor(seconds)} seconds ago`;
    }
  
    if (seconds < 3600) {
      return `${Math.floor(seconds / 60)} minutes ago`;
    }
  
    if (seconds < 86400) {
      return `${Math.floor(seconds / 3600)} hours ago`;
    }
  
    return `${Math.floor(seconds / 86400)} days ago`;
  }
  
  function formatDateTime(value) {
    if (!value) {
      return "—";
    }
  
    const date = new Date(value);
  
    if (Number.isNaN(date.getTime())) {
      return "—";
    }
  
    return date.toLocaleString("en-LK", {
      timeZone: "Asia/Colombo",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }
  
  function formatSpeed(value) {
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0
    )
      ? `${value.toFixed(1)} km/h`
      : "—";
  }
  
  function formatDistance(value) {
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      value >= 0
    )
      ? `${value.toFixed(2)} km`
      : "—";
  }
  
  // =====================================================
  // TRACKING STATUS BADGE
  // =====================================================
  
  function TrackingBadge({ status }) {
    const config =
      STATUS_CONFIG[status] ||
      STATUS_CONFIG.NO_LOCATION;
  
    const Icon = config.icon;
  
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[10px] font-bold ${config.className}`}>
  
        <Icon size={12} />
  
        {config.label}
  
      </span>
    );
  }
  
  // =====================================================
  // MOVEMENT STATUS
  // =====================================================
  
  function MovementStatus({ vehicle }) {
    if (vehicle.isMoving === true) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
  
          <Navigation size={14} />
  
          Moving
  
        </span>
      );
    }
  
    if (vehicle.isMoving === false) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
  
          <CirclePause size={14} />
  
          No significant movement
  
        </span>
      );
    }
  
    return (
      <span className="text-xs text-[#71809C]">
        Unknown
      </span>
    );
  }
  
  // =====================================================
  // MAIN VEHICLE TRACKING TABLE
  // =====================================================
  
  export default function VehicleTrackingTable({
    vehicles = [],
  
    selectedVehicleId = null,
  
    followVehicle = false,
  
    loading = false,
  
    refreshing = false,
  
    dataReady = true,
  
    onSelectVehicle,
  
    onFollowVehicle,
  
    onStopFollowing,
  
    onRefresh,
  }) {
    // ===================================================
    // SEARCH AND FILTERS
    // ===================================================
  
    const [search, setSearch] =
      useState("");
  
    const [statusFilter, setStatusFilter] =
      useState("ALL");
  
    const [movementFilter, setMovementFilter] =
      useState("ALL");
  
    const [sortBy, setSortBy] =
      useState("STATUS");
  
    // ===================================================
    // FILTERED VEHICLES
    // ===================================================
  
    const filteredVehicles = useMemo(() => {
      const source =
        Array.isArray(vehicles)
          ? vehicles
          : [];
  
      const query =
        search.trim().toLowerCase();
  
      const filtered =
        source.filter((vehicle) => {
          const searchableText = [
            vehicle.vehicleNumber,
  
            vehicle.vehicleId,
  
            vehicle.deliveryPersonName,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
  
          if (
            query &&
            !searchableText.includes(query)
          ) {
            return false;
          }
  
          if (
            statusFilter !== "ALL" &&
            vehicle.trackingStatus !==
              statusFilter
          ) {
            return false;
          }
  
          if (
            movementFilter === "MOVING" &&
            vehicle.isMoving !== true
          ) {
            return false;
          }
  
          if (
            movementFilter === "STATIONARY" &&
            vehicle.isMoving !== false
          ) {
            return false;
          }
  
          if (
            movementFilter === "UNKNOWN" &&
            vehicle.isMoving !== null &&
            vehicle.isMoving !== undefined
          ) {
            return false;
          }
  
          return true;
        });
  
      return [...filtered].sort((first, second) => {
        if (sortBy === "NAME") {
          return String(
            first.vehicleNumber
          ).localeCompare(
            String(second.vehicleNumber),
            undefined,
            {
              numeric: true,
            }
          );
        }
  
        if (sortBy === "LATEST") {
          const firstTime =
            Date.parse(
              first.lastUpdated || ""
            );
  
          const secondTime =
            Date.parse(
              second.lastUpdated || ""
            );
  
          return (
            (Number.isFinite(secondTime)
              ? secondTime
              : 0) -
            (Number.isFinite(firstTime)
              ? firstTime
              : 0)
          );
        }
  
        if (sortBy === "DISTANCE") {
          return (
            (
              second.observedDistanceKm || 0
            ) -
            (
              first.observedDistanceKm || 0
            )
          );
        }
  
        const difference =
          (
            STATUS_PRIORITY[
              first.trackingStatus
            ] ?? 4
          ) -
          (
            STATUS_PRIORITY[
              second.trackingStatus
            ] ?? 4
          );
  
        if (difference !== 0) {
          return difference;
        }
  
        return String(
          first.vehicleNumber
        ).localeCompare(
          String(second.vehicleNumber),
          undefined,
          {
            numeric: true,
          }
        );
      });
    }, [
      vehicles,
      search,
      statusFilter,
      movementFilter,
      sortBy,
    ]);
  
    const hasFilters =
      search.trim() !== "" ||
      statusFilter !== "ALL" ||
      movementFilter !== "ALL" ||
      sortBy !== "STATUS";
  
    function clearFilters() {
      setSearch("");
  
      setStatusFilter("ALL");
  
      setMovementFilter("ALL");
  
      setSortBy("STATUS");
    }
  
    // ===================================================
    // FOLLOW VEHICLE
    // ===================================================
  
    function handleFollow(vehicle) {
      const selected =
        String(vehicle.vehicleId) ===
        String(selectedVehicleId);
  
      if (
        selected &&
        followVehicle
      ) {
        onStopFollowing?.();
  
        return;
      }
  
      onFollowVehicle?.(
        vehicle.vehicleId
      );
    }
  
    // ===================================================
    // RENDER
    // ===================================================
  
    return (
      <section className={`${CARD_CLASS} overflow-hidden`}>
  
        {/* TABLE HEADER */}
  
        <div className="border-b border-[#E5EAF5] p-5">
  
          <div className="flex flex-wrap items-center justify-between gap-4">
  
            <div className="flex items-center gap-3">
  
              <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">
  
                <Truck size={22} />
  
              </div>
  
              <div>
  
                <h3 className="text-lg font-extrabold text-[#17265B]">
                  Delivery Vehicles
                </h3>
  
                <p className="mt-1 text-xs text-[#71809C]">
  
                  Select a vehicle to inspect or
                  follow its recorded position.
  
                </p>
  
              </div>
  
            </div>
  
            {typeof onRefresh === "function" && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className={SMALL_BUTTON}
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
            )}
  
          </div>
  
          {/* SEARCH AND FILTERS */}
  
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
  
            <div className="relative">
  
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-3 text-[#71809C]"
              />
  
              <input
                type="text"
                value={search}
                onChange={(event) =>
                  setSearch(
                    event.target.value
                  )
                }
                placeholder="Search vehicles..."
                aria-label="Search delivery vehicles"
                className="w-full rounded-xl border border-[#E5EAF5] py-3 pl-10 pr-3 text-xs text-[#17265B] outline-none focus:border-[#3654FF]"
              />
  
            </div>
  
            <select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(
                  event.target.value
                )
              }
              aria-label="Filter tracking status"
              className="rounded-xl border border-[#E5EAF5] bg-white px-3 py-3 text-xs text-[#17265B] outline-none focus:border-[#3654FF]"
            >
              <option value="ALL">
                All Tracking Statuses
              </option>
  
              <option value="LIVE">
                Live
              </option>
  
              <option value="DELAYED">
                Delayed
              </option>
  
              <option value="OFFLINE">
                Offline
              </option>
  
              <option value="NO_LOCATION">
                No Location
              </option>
            </select>
  
            <select
              value={movementFilter}
              onChange={(event) =>
                setMovementFilter(
                  event.target.value
                )
              }
              aria-label="Filter movement status"
              className="rounded-xl border border-[#E5EAF5] bg-white px-3 py-3 text-xs text-[#17265B] outline-none focus:border-[#3654FF]"
            >
              <option value="ALL">
                All Movement Statuses
              </option>
  
              <option value="MOVING">
                Moving
              </option>
  
              <option value="STATIONARY">
                No Significant Movement
              </option>
  
              <option value="UNKNOWN">
                Unknown Movement
              </option>
            </select>
  
            <select
              value={sortBy}
              onChange={(event) =>
                setSortBy(
                  event.target.value
                )
              }
              aria-label="Sort vehicles"
              className="rounded-xl border border-[#E5EAF5] bg-white px-3 py-3 text-xs text-[#17265B] outline-none focus:border-[#3654FF]"
            >
              <option value="STATUS">
                Sort by Tracking Status
              </option>
  
              <option value="NAME">
                Sort by Vehicle Number
              </option>
  
              <option value="LATEST">
                Latest GPS Update
              </option>
  
              <option value="DISTANCE">
                Observed Distance
              </option>
            </select>
  
          </div>
  
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
  
            <p className="text-xs text-[#71809C]">
  
              Showing{" "}
  
              {filteredVehicles.length}
  
              {" "}of{" "}
  
              {vehicles.length}
  
              {" "}vehicles
  
            </p>
  
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#3654FF] hover:underline"
              >
                <X size={14} />
  
                Clear Filters
              </button>
            )}
  
          </div>
  
        </div>
  
        {/* LOADING STATE */}
  
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 p-12">
  
            <Loader2
              size={28}
              className="animate-spin text-[#3654FF]"
            />
  
            <p className="text-xs text-[#71809C]">
  
              Loading delivery vehicles...
  
            </p>
  
          </div>
        ) : !dataReady ? (
          <div className="p-10 text-center">
  
            <WifiOff
              size={35}
              className="mx-auto mb-3 text-gray-400"
            />
  
            <p className="font-bold text-[#17265B]">
  
              Tracking Data Unavailable
  
            </p>
  
            <p className="mt-2 text-xs text-[#71809C]">
  
              Refresh the tracking service to retrieve
              vehicle information.
  
            </p>
  
          </div>
        ) : filteredVehicles.length === 0 ? (
          <div className="p-12 text-center">
  
            <Truck
              size={38}
              className="mx-auto mb-3 text-gray-300"
            />
  
            <p className="font-bold text-[#17265B]">
  
              No Vehicles Found
  
            </p>
  
            <p className="mt-2 text-xs text-[#71809C]">
  
              {hasFilters
                ? "Try changing the current search or filters."
                : "No registered delivery vehicles were returned."}
  
            </p>
  
          </div>
        ) : (
          <div className="overflow-x-auto">
  
            <table className="w-full min-w-[1050px] text-left">
  
              <thead className="bg-[#F8FAFF] text-[10px] font-bold uppercase tracking-wide text-[#71809C]">
  
                <tr>
  
                  <th className="px-5 py-4">
                    Vehicle
                  </th>
  
                  <th className="px-4 py-4">
                    Delivery Person
                  </th>
  
                  <th className="px-4 py-4">
                    Tracking Status
                  </th>
  
                  <th className="px-4 py-4">
                    Movement
                  </th>
  
                  <th className="px-4 py-4">
                    Estimated Speed
                  </th>
  
                  <th className="px-4 py-4">
                    Observed Distance
                  </th>
  
                  <th className="px-4 py-4">
                    Last GPS Update
                  </th>
  
                  <th className="px-4 py-4">
                    Actions
                  </th>
  
                </tr>
  
              </thead>
  
              <tbody className="divide-y divide-[#E5EAF5]">
  
                {filteredVehicles.map(
                  (vehicle) => {
                    const selected =
                      String(vehicle.vehicleId) ===
                      String(selectedVehicleId);
  
                    const located =
                      hasValidLocation(vehicle);
  
                    const following =
                      selected &&
                      followVehicle;
  
                    return (
                      <tr
                        key={vehicle.vehicleId}
                        className={`transition ${
                          selected
                            ? "bg-[#EDF1FF]"
                            : "hover:bg-[#F8FAFF]"
                        }`}
                      >
  
                        {/* VEHICLE NUMBER */}
  
                        <td className="px-5 py-5">
  
                          <button
                            type="button"
                            onClick={() =>
                              onSelectVehicle?.(
                                vehicle.vehicleId
                              )
                            }
                            className="flex items-center gap-3 text-left"
                            aria-pressed={selected}
                          >
  
                            <div className={`rounded-xl p-3 ${
                              selected
                                ? "bg-[#3654FF] text-white"
                                : "bg-[#EDF1FF] text-[#3654FF]"
                            }`}>
  
                              <Truck size={20} />
  
                            </div>
  
                            <div>
  
                              <p className="whitespace-nowrap text-sm font-extrabold text-[#17265B]">
  
                                {vehicle.vehicleNumber}
  
                              </p>
  
                              <p className="mt-1 text-[10px] text-[#71809C]">
  
                                Vehicle ID:{" "}
  
                                {vehicle.vehicleId}
  
                              </p>
  
                            </div>
  
                            {selected && (
                              <ChevronRight
                                size={15}
                                className="text-[#3654FF]"
                              />
                            )}
  
                          </button>
  
                        </td>
  
                        {/* DELIVERY PERSON */}
  
                        <td className="px-4 py-5 text-xs text-[#17265B]">
  
                          {vehicle.deliveryPersonName ||
                            "Not available"}
  
                        </td>
  
                        {/* GPS TRACKING STATUS */}
  
                        <td className="px-4 py-5">
  
                          <TrackingBadge
                            status={
                              vehicle.trackingStatus
                            }
                          />
  
                        </td>
  
                        {/* VEHICLE MOVEMENT */}
  
                        <td className="px-4 py-5">
  
                          <MovementStatus
                            vehicle={vehicle}
                          />
  
                        </td>
  
                        {/* ESTIMATED SPEED */}
  
                        <td className="whitespace-nowrap px-4 py-5 text-xs font-semibold text-[#17265B]">
  
                          {formatSpeed(
                            vehicle.estimatedSpeedKmh
                          )}
  
                        </td>
  
                        {/* OBSERVED DISTANCE */}
  
                        <td className="whitespace-nowrap px-4 py-5 text-xs font-semibold text-[#17265B]">
  
                          {formatDistance(
                            vehicle.observedDistanceKm
                          )}
  
                        </td>
  
                        {/* LAST UPDATE */}
  
                        <td className="whitespace-nowrap px-4 py-5">
  
                          <p className="text-xs font-bold text-[#17265B]">
  
                            {formatAge(
                              vehicle.secondsSinceUpdate
                            )}
  
                          </p>
  
                          <p className="mt-1 text-[10px] text-[#71809C]">
  
                            {formatDateTime(
                              vehicle.lastUpdated
                            )}
  
                          </p>
  
                        </td>
  
                        {/* ACTIONS */}
  
                        <td className="px-4 py-5">
  
                          <div className="flex flex-wrap gap-2">
  
                            <button
                              type="button"
                              onClick={() =>
                                onSelectVehicle?.(
                                  vehicle.vehicleId
                                )
                              }
                              disabled={!located}
                              className={SMALL_BUTTON}
                            >
                              <MapPin size={14} />
  
                              Locate
                            </button>
  
                            <button
                              type="button"
                              onClick={() =>
                                handleFollow(vehicle)
                              }
                              disabled={!located}
                              className={`${SMALL_BUTTON} ${
                                following
                                  ? "!border-[#3654FF] !bg-[#3654FF] !text-white"
                                  : ""
                              }`}
                            >
                              <Navigation size={14} />
  
                              {following
                                ? "Following"
                                : "Follow"}
                            </button>
  
                          </div>
  
                        </td>
  
                      </tr>
                    );
                  }
                )}
  
              </tbody>
  
            </table>
  
          </div>
        )}
  
        <div className="border-t border-[#E5EAF5] bg-[#F8FAFF] px-5 py-4 text-[11px] leading-5 text-[#71809C]">
  
          Estimated speed and observed distance are
          calculated from received GPS measurements.
          They are not certified speedometer readings
          or complete road-travel distances.
  
        </div>
  
      </section>
    );
  }