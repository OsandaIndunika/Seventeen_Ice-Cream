import { useMemo } from "react";

import {
  Clock3,
  Banknote,
  TrendingUp,
  Receipt,
} from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

// =====================================================
// NUMBER HELPERS
// =====================================================

function numberValue(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const result = Number(value);

  return Number.isFinite(result)
    ? result
    : null;
}

function formatMoney(value) {
  const number = numberValue(value);

  if (number === null) {
    return "—";
  }

  return `Rs. ${new Intl.NumberFormat("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number)}`;
}

function formatAxis(value) {
  const number = Number(value);

  if (Math.abs(number) >= 1000000) {
    return `${Number(
      (number / 1000000).toFixed(1)
    )}M`;
  }

  if (Math.abs(number) >= 1000) {
    return `${Number(
      (number / 1000).toFixed(1)
    )}k`;
  }

  return String(number);
}

// =====================================================
// TIME FORMATTING
// =====================================================

function formatHour(hour) {
  const numericHour = Number(hour);

  if (
    !Number.isInteger(numericHour) ||
    numericHour < 0 ||
    numericHour > 23
  ) {
    return "—";
  }

  const period =
    numericHour >= 12
      ? "PM"
      : "AM";

  const displayHour =
    numericHour % 12 || 12;

  return `${displayHour}:00 ${period}`;
}

function formatDate(value) {
  if (!value) {
    return "—";
  }

  const date = new Date(
    `${value}T12:00:00Z`
  );

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",

    month: "long",

    year: "numeric",

    timeZone: "UTC",
  }).format(date);
}

// =====================================================
// CUSTOM TOOLTIP
// =====================================================

function HourlyTooltip({
  active,
  payload,
}) {
  if (
    !active ||
    !payload?.length
  ) {
    return null;
  }

  const row =
    payload[0]?.payload;

  return (
    <div className="min-w-[230px] rounded-xl border border-[#E5EAF5] bg-white p-4 shadow-lg">

      <p className="mb-3 font-bold text-[#17265B]">

        {formatHour(row?.hour)}

      </p>

      <div className="space-y-2 text-xs">

        <div className="flex justify-between gap-4">

          <span className="text-gray-600">

            Outlet Cash

          </span>

          <span className="font-semibold text-[#3654FF]">

            {formatMoney(
              row?.outletCashCollected
            )}

          </span>

        </div>

        <div className="flex justify-between gap-4">

          <span className="text-gray-600">

            Vehicle Cash

          </span>

          <span className="font-semibold text-[#059669]">

            {formatMoney(
              row?.vehicleCashCollected
            )}

          </span>

        </div>

        <div className="flex justify-between gap-4 border-t border-[#E5EAF5] pt-3 font-bold text-[#17265B]">

          <span>Total Cash</span>

          <span>

            {formatMoney(
              row?.totalCashCollected
            )}

          </span>

        </div>

        <p className="text-gray-500">

          Confirmed transactions:{" "}

          {row?.totalCashTransactionCount ?? "—"}

        </p>

      </div>

    </div>
  );
}

// =====================================================
// HOURLY CHART COMPONENT
// =====================================================

export default function HourlyCashCollectionChart({
  data = [],

  businessDate,
}) {
  const rows = useMemo(() => {
    if (!Array.isArray(data)) {
      return [];
    }

    return data
      .filter(
        (row) =>
          row?.hour !== null &&
          row?.hour !== undefined &&
          Number.isInteger(Number(row.hour)) &&
          Number(row.hour) >= 0 &&
          Number(row.hour) <= 23
      )
      .map((row) => ({
        ...row,

        hour: Number(row.hour),

        outletCashCollected:
          numberValue(row.outletCashCollected),

        vehicleCashCollected:
          numberValue(row.vehicleCashCollected),

        totalCashCollected:
          numberValue(row.totalCashCollected),

        totalCashTransactionCount:
          numberValue(
            row.totalCashTransactionCount
          ),
      }))
      .sort((a, b) => a.hour - b.hour);
  }, [data]);

  const statistics = useMemo(() => {
    let total = 0;

    let transactions = 0;

    let peakHour = null;

    let completeAmounts =
      rows.length === 24;

    let completeCounts =
      rows.length === 24;

    for (const row of rows) {
      if (row.totalCashCollected === null) {
        completeAmounts = false;
      } else {
        total += row.totalCashCollected;

        if (
          row.totalCashCollected > 0 &&
          (
            peakHour === null ||
            row.totalCashCollected >
              peakHour.totalCashCollected
          )
        ) {
          peakHour = row;
        }
      }

      if (
        row.totalCashTransactionCount === null
      ) {
        completeCounts = false;
      } else {
        transactions +=
          row.totalCashTransactionCount;
      }
    }

    return {
      total:
        completeAmounts
          ? total
          : null,

      transactions:
        completeCounts
          ? transactions
          : null,

      peakHour:
        completeAmounts
          ? peakHour
          : null,
    };
  }, [rows]);

  const hasData =
    rows.some(
      (row) =>
        row.outletCashCollected !== null ||
        row.vehicleCashCollected !== null
    );

  return (
    <div className="rounded-[20px] border border-[#E5EAF5] bg-white p-5 shadow-sm lg:p-6">

      {/* HEADER */}

      <div className="mb-6 flex items-start gap-3">

        <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">

          <Clock3 size={24} />

        </div>

        <div>

          <h2 className="text-lg font-bold text-[#17265B]">

            Hourly Cash Collections

          </h2>

          <p className="mt-1 text-xs text-gray-500">

            Cash collection activity throughout the selected day.

          </p>

          <p className="mt-2 text-xs font-semibold text-[#71809C]">

            {formatDate(businessDate)} · Sri Lanka Time

          </p>

        </div>

      </div>

      {/* STATISTICS */}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">

        <div className="rounded-xl bg-emerald-50 p-4">

          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">

            <Banknote size={16} />

            Daily Cash Total

          </div>

          <p className="mt-2 text-lg font-extrabold text-emerald-800">

            {formatMoney(statistics.total)}

          </p>

        </div>

        <div className="rounded-xl bg-[#EDF1FF] p-4">

          <div className="flex items-center gap-2 text-xs font-semibold text-[#3654FF]">

            <TrendingUp size={16} />

            Peak Collection Hour

          </div>

          <p className="mt-2 text-lg font-extrabold text-[#17265B]">

            {statistics.peakHour
              ? formatHour(
                  statistics.peakHour.hour
                )
              : "—"}

          </p>

          <p className="mt-1 text-xs text-[#71809C]">

            {statistics.peakHour
              ? formatMoney(
                  statistics.peakHour
                    .totalCashCollected
                )
              : "No peak hour available"}

          </p>

        </div>

        <div className="rounded-xl bg-[#F3F6FC] p-4">

          <div className="flex items-center gap-2 text-xs font-semibold text-[#71809C]">

            <Receipt size={16} />

            Cash Transactions

          </div>

          <p className="mt-2 text-lg font-extrabold text-[#17265B]">

            {statistics.transactions === null
              ? "—"
              : statistics.transactions.toLocaleString(
                  "en-LK"
                )}

          </p>

        </div>

      </div>

      {/* CHART */}

      {hasData ? (

        <div className="h-[340px] w-full min-w-0">

          <ResponsiveContainer
            width="100%"
            height="100%"
          >

            <AreaChart
              data={rows}
              margin={{
                top: 10,
                right: 10,
                left: 0,
                bottom: 5,
              }}
            >

              <CartesianGrid
                strokeDasharray="4 4"
                vertical={false}
                stroke="#E7ECF5"
              />

              <XAxis
                dataKey="hour"
                tickFormatter={(hour) =>
                  `${String(hour).padStart(2, "0")}:00`
                }
                tick={{
                  fill: "#71809C",
                  fontSize: 11,
                }}
                axisLine={false}
                tickLine={false}
                minTickGap={22}
              />

              <YAxis
                tickFormatter={formatAxis}
                tick={{
                  fill: "#71809C",
                  fontSize: 11,
                }}
                axisLine={false}
                tickLine={false}
                width={55}
              />

              <Tooltip
                content={<HourlyTooltip />}
              />

              <Legend
                iconType="circle"
                wrapperStyle={{
                  fontSize: "12px",
                  paddingTop: "16px",
                }}
              />

              <Area
                type="linear"
                dataKey="outletCashCollected"
                name="Outlet Cash"
                stroke="#3654FF"
                strokeWidth={2}
                fill="#3654FF"
                fillOpacity={0.12}
                connectNulls={false}
                isAnimationActive={false}
              />

              <Area
                type="linear"
                dataKey="vehicleCashCollected"
                name="Vehicle Cash"
                stroke="#059669"
                strokeWidth={2}
                fill="#10B981"
                fillOpacity={0.12}
                connectNulls={false}
                isAnimationActive={false}
              />

            </AreaChart>

          </ResponsiveContainer>

        </div>

      ) : (

        <div className="flex h-[300px] flex-col items-center justify-center rounded-xl bg-[#F8FAFC]">

          <Clock3
            size={36}
            className="text-[#B7C4DF]"
          />

          <p className="mt-3 text-sm text-[#71809C]">

            No hourly collection information is available.

          </p>

        </div>

      )}

      {hasData && statistics.total === 0 && (

        <p className="mt-3 text-center text-xs text-gray-500">

          No confirmed cash was collected on this date.

        </p>

      )}

    </div>
  );
}