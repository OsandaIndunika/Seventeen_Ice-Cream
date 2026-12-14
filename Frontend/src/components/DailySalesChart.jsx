import { useMemo } from "react";

import {
  BarChart3,
  Banknote,
  CalendarDays,
  TrendingUp,
} from "lucide-react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

// =====================================================
// CHART COLORS
// =====================================================

const COLORS = {
  outlet: "#3654FF",

  vehicle: "#17265B",

  outletCash: "#10B981",

  vehicleCash: "#0F766E",
};

// =====================================================
// NUMERIC HELPERS
// =====================================================

function numberValue(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number)
    ? number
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
// DATE FORMATTING
// =====================================================

function formatDate(value, includeYear = false) {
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
    day: "2-digit",

    month: "short",

    ...(includeYear
      ? { year: "numeric" }
      : {}),

    timeZone: "UTC",
  }).format(date);
}

// =====================================================
// CUSTOM TOOLTIP
// =====================================================

function ChartTooltip({
  active,
  payload,
  label,
}) {
  if (
    !active ||
    !payload?.length
  ) {
    return null;
  }

  const row = payload[0]?.payload;

  const isCash = payload.some(
    (entry) =>
      entry.dataKey === "outletCashCollected" ||
      entry.dataKey === "vehicleCashCollected"
  );

  const total = isCash
    ? row?.totalCashCollected
    : row?.totalSales;

  const transactions = isCash
    ? row?.totalCashTransactionCount
    : row?.totalTransactionCount;

  return (
    <div className="min-w-[220px] rounded-xl border border-[#E5EAF5] bg-white p-4 shadow-lg">

      <p className="mb-3 text-sm font-bold text-[#17265B]">

        {formatDate(
          row?.businessDate || label,
          true
        )}

      </p>

      <div className="space-y-2">

        {payload.map((entry) => (

          <div
            key={entry.dataKey}
            className="flex items-center justify-between gap-5 text-xs"
          >

            <span className="flex items-center gap-2 text-gray-600">

              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                  backgroundColor: entry.color,
                }}
              />

              {entry.name}

            </span>

            <span className="font-semibold text-[#17265B]">

              {formatMoney(entry.value)}

            </span>

          </div>

        ))}

      </div>

      <div className="mt-3 border-t border-[#E5EAF5] pt-3">

        <div className="flex justify-between gap-4 text-sm font-bold text-[#17265B]">

          <span>Total</span>

          <span>

            {formatMoney(total)}

          </span>

        </div>

        <p className="mt-2 text-xs text-gray-500">

          {transactions ?? "—"} transactions

        </p>

      </div>

    </div>
  );
}

// =====================================================
// EMPTY CHART
// =====================================================

function EmptyChart({
  message,
}) {
  return (
    <div className="flex h-[300px] flex-col items-center justify-center rounded-xl bg-[#F8FAFC]">

      <BarChart3
        size={36}
        className="text-[#B7C4DF]"
      />

      <p className="mt-3 text-sm font-semibold text-[#71809C]">

        {message}

      </p>

    </div>
  );
}

// =====================================================
// MAIN DAILY CHART COMPONENT
// =====================================================

export default function DailySalesChart({
  data = [],

  fromDate,

  toDate,
}) {
  const rows = useMemo(() => {
    if (!Array.isArray(data)) {
      return [];
    }

    return data
      .filter((row) => row?.businessDate)
      .map((row) => ({
        ...row,

        outletSales:
          numberValue(row.outletSales),

        vehicleSales:
          numberValue(row.vehicleSales),

        totalSales:
          numberValue(row.totalSales),

        outletCashCollected:
          numberValue(row.outletCashCollected),

        vehicleCashCollected:
          numberValue(row.vehicleCashCollected),

        totalCashCollected:
          numberValue(row.totalCashCollected),
      }))
      .sort((a, b) =>
        a.businessDate.localeCompare(
          b.businessDate
        )
      );
  }, [data]);

  const totals = useMemo(() => {
    function sumField(field) {
      if (
        !rows.length ||
        rows.some((row) => row[field] === null)
      ) {
        return null;
      }

      return rows.reduce(
        (sum, row) => sum + row[field],
        0
      );
    }

    return {
      sales: sumField("totalSales"),

      cash: sumField("totalCashCollected"),
    };
  }, [rows]);

  const hasSales =
    rows.some(
      (row) =>
        row.outletSales !== null ||
        row.vehicleSales !== null
    );

  const hasCash =
    rows.some(
      (row) =>
        row.outletCashCollected !== null ||
        row.vehicleCashCollected !== null
    );

  const periodLabel =
    fromDate && toDate
      ? `${formatDate(fromDate, true)} – ${formatDate(toDate, true)}`
      : "Selected reporting period";

  return (
    <div className="space-y-6">

      {/* DAILY SALES CHART */}

      <div className="rounded-[20px] border border-[#E5EAF5] bg-white p-5 shadow-sm lg:p-6">

        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">

          <div className="flex items-start gap-3">

            <div className="rounded-xl bg-[#EDF1FF] p-3 text-[#3654FF]">

              <TrendingUp size={23} />

            </div>

            <div>

              <h2 className="text-lg font-bold text-[#17265B]">

                Daily Sales Overview

              </h2>

              <p className="mt-1 text-xs text-gray-500">

                Outlet sales and completed vehicle sales.

              </p>

              <p className="mt-2 flex items-center gap-2 text-xs font-medium text-[#71809C]">

                <CalendarDays size={14} />

                {periodLabel}

              </p>

            </div>

          </div>

          <div className="rounded-xl bg-[#EDF1FF] px-5 py-3">

            <p className="text-xs font-medium text-[#71809C]">

              Total Sales in Period

            </p>

            <p className="mt-1 text-xl font-extrabold text-[#17265B]">

              {formatMoney(totals.sales)}

            </p>

          </div>

        </div>

        {hasSales ? (

          <div className="h-[340px] min-w-0 w-full">

            <ResponsiveContainer
              width="100%"
              height="100%"
            >

              <BarChart
                data={rows}
                margin={{
                  top: 15,
                  right: 10,
                  left: 0,
                  bottom: 5,
                }}
                barCategoryGap="20%"
              >

                <CartesianGrid
                  strokeDasharray="4 4"
                  vertical={false}
                  stroke="#E7ECF5"
                />

                <XAxis
                  dataKey="businessDate"
                  tickFormatter={(value) =>
                    formatDate(value)
                  }
                  tick={{
                    fill: "#71809C",
                    fontSize: 11,
                  }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                />

                <YAxis
                  tickFormatter={formatAxis}
                  tick={{
                    fill: "#71809C",
                    fontSize: 11,
                  }}
                  tickLine={false}
                  axisLine={false}
                  width={55}
                />

                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{
                    fill: "#F3F6FC",
                  }}
                />

                <Legend
                  iconType="circle"
                  wrapperStyle={{
                    fontSize: "12px",
                    paddingTop: "16px",
                  }}
                />

                <Bar
                  dataKey="outletSales"
                  name="Outlet Sales"
                  fill={COLORS.outlet}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={38}
                  isAnimationActive={false}
                />

                <Bar
                  dataKey="vehicleSales"
                  name="Vehicle Sales"
                  fill={COLORS.vehicle}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={38}
                  isAnimationActive={false}
                />

              </BarChart>

            </ResponsiveContainer>

          </div>

        ) : (

          <EmptyChart
            message="No daily sales information is available."
          />

        )}

        {hasSales && totals.sales === 0 && (

          <p className="mt-3 text-center text-xs text-gray-500">

            No recorded sales during this period.

          </p>

        )}

      </div>

      {/* DAILY CASH COLLECTION CHART */}

      <div className="rounded-[20px] border border-[#E5EAF5] bg-white p-5 shadow-sm lg:p-6">

        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">

          <div className="flex items-start gap-3">

            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-600">

              <Banknote size={23} />

            </div>

            <div>

              <h2 className="text-lg font-bold text-[#17265B]">

                Daily Cash Collections

              </h2>

              <p className="mt-1 text-xs text-gray-500">

                Confirmed physical cash from outlets and vehicles.

              </p>

              <p className="mt-2 flex items-center gap-2 text-xs font-medium text-[#71809C]">

                <CalendarDays size={14} />

                {periodLabel}

              </p>

            </div>

          </div>

          <div className="rounded-xl bg-emerald-50 px-5 py-3">

            <p className="text-xs font-medium text-emerald-700">

              Total Cash in Period

            </p>

            <p className="mt-1 text-xl font-extrabold text-emerald-800">

              {formatMoney(totals.cash)}

            </p>

          </div>

        </div>

        {hasCash ? (

          <div className="h-[340px] min-w-0 w-full">

            <ResponsiveContainer
              width="100%"
              height="100%"
            >

              <BarChart
                data={rows}
                margin={{
                  top: 15,
                  right: 10,
                  left: 0,
                  bottom: 5,
                }}
                barCategoryGap="20%"
              >

                <CartesianGrid
                  strokeDasharray="4 4"
                  vertical={false}
                  stroke="#E7ECF5"
                />

                <XAxis
                  dataKey="businessDate"
                  tickFormatter={(value) =>
                    formatDate(value)
                  }
                  tick={{
                    fill: "#71809C",
                    fontSize: 11,
                  }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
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
                  content={<ChartTooltip />}
                  cursor={{
                    fill: "#F3F6FC",
                  }}
                />

                <Legend
                  iconType="circle"
                  wrapperStyle={{
                    fontSize: "12px",
                    paddingTop: "16px",
                  }}
                />

                <Bar
                  dataKey="outletCashCollected"
                  name="Outlet Cash"
                  fill={COLORS.outletCash}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={38}
                  isAnimationActive={false}
                />

                <Bar
                  dataKey="vehicleCashCollected"
                  name="Vehicle Cash"
                  fill={COLORS.vehicleCash}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={38}
                  isAnimationActive={false}
                />

              </BarChart>

            </ResponsiveContainer>

          </div>

        ) : (

          <EmptyChart
            message="No daily cash collection information is available."
          />

        )}

        {hasCash && totals.cash === 0 && (

          <p className="mt-3 text-center text-xs text-gray-500">

            No confirmed cash collections during this period.

          </p>

        )}

      </div>

    </div>
  );
}