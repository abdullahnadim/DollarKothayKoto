'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardSummary } from '@/lib/calculations';
import { formatBdt } from '@/lib/format';
import type { UniversalCalculationResult } from '@/lib/types';

interface AnalyticsChartsProps {
  activeResult: UniversalCalculationResult;
  summary: DashboardSummary;
}

const CHART_COLORS = ['#171715', '#0e7c5d', '#9a5f13', '#b63e34', '#5a5a54'];

export function AnalyticsCharts({
  activeResult,
  summary,
}: AnalyticsChartsProps) {
  const costDistributionData = [
    { name: 'Base Cost', value: activeResult.baseCostBdt },
    {
      name: 'FX / Spread',
      value: activeResult.conversionChargesBdt,
    },
    {
      name: 'Cash-Out / Send',
      value: Number(
        (activeResult.cashOutChargesBdt + activeResult.sendMoneyFeeBdt).toFixed(
          2
        )
      ),
    },
    {
      name: 'Bank / Card / Other',
      value: Number(
        (
          activeResult.bankChargesBdt +
          activeResult.cardFeesBdt +
          activeResult.otherChargesBdt
        ).toFixed(2)
      ),
    },
    { name: 'Tax / VAT', value: activeResult.totalTaxBdt },
  ].filter((d) => d.value > 0);

  return (
    <section
      aria-label="Financial analytics charts"
      className="grid grid-cols-1 gap-4 lg:grid-cols-3"
    >
      {/* 1. Active Calculation Cost Distribution */}
      <div className="rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]">
        <div className="mb-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Active Cost Distribution
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            Share of base cost vs fees & taxes in current calculation
          </p>
        </div>

        {costDistributionData.length > 0 ? (
          <div className="flex items-center gap-3">
            <div className="h-44 w-40 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={costDistributionData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={38}
                    outerRadius={62}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {costDistributionData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val: number) => formatBdt(val)}
                    contentStyle={{
                      fontSize: '11px',
                      borderRadius: '6px',
                      border: '1px solid #e4e4de',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-1.5 text-[11px]">
              {costDistributionData.map((item, idx) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          CHART_COLORS[idx % CHART_COLORS.length],
                      }}
                    />
                    <span className="truncate text-[var(--text-secondary)]">
                      {item.name}
                    </span>
                  </div>
                  <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatBdt(item.value)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex h-44 items-center justify-center text-xs text-[var(--text-muted)]">
            Enter an amount to inspect cost distribution.
          </div>
        )}
      </div>

      {/* 2. Expenditure by Payment Method */}
      <div className="rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]">
        <div className="mb-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Spend by Payment Method
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            Aggregated from logged transactions
          </p>
        </div>

        {summary.byMethodSeries.length > 0 ? (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.byMethodSeries}
                margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ecece7" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#5a5a54' }}
                  axisLine={{ stroke: '#e4e4de' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#5a5a54' }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  formatter={(val: number) => formatBdt(val)}
                  contentStyle={{
                    fontSize: '11px',
                    borderRadius: '6px',
                    border: '1px solid #e4e4de',
                  }}
                />
                <Bar dataKey="totalBdt" fill="#171715" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-44 items-center justify-center text-xs text-[var(--text-muted)]">
            No transactions logged yet.
          </div>
        )}
      </div>

      {/* 3. Monthly Purchase Expenditure */}
      <div className="rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]">
        <div className="mb-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Monthly Expenditure
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            Total BDT spend vs fees & taxes by month
          </p>
        </div>

        {summary.monthlySeries.length > 0 ? (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.monthlySeries}
                margin={{ top: 6, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ecece7" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 10, fill: '#5a5a54' }}
                  axisLine={{ stroke: '#e4e4de' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#5a5a54' }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                />
                <Tooltip
                  formatter={(val: number) => formatBdt(val)}
                  contentStyle={{
                    fontSize: '11px',
                    borderRadius: '6px',
                    border: '1px solid #e4e4de',
                  }}
                />
                <Bar
                  dataKey="expenditureBdt"
                  name="Total Spend"
                  fill="#0e7c5d"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="chargesBdt"
                  name="Fees & Tax"
                  fill="#b63e34"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="flex h-44 items-center justify-center text-xs text-[var(--text-muted)]">
            No monthly history available yet.
          </div>
        )}
      </div>
    </section>
  );
}
