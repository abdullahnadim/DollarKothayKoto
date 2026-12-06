'use client';

import type { DashboardSummary } from '@/lib/calculations';
import { formatBdt } from '@/lib/format';
import type { UniversalCalculationResult } from '@/lib/types';

interface SummaryMetricsProps {
  activeResult: UniversalCalculationResult;
  summary: DashboardSummary;
}

export function SummaryMetrics({
  activeResult,
  summary,
}: SummaryMetricsProps) {
  const items = [
    {
      label: 'My Real USD Rate',
      value:
        activeResult.effectiveBdtPerUsd !== null
          ? formatBdt(activeResult.effectiveBdtPerUsd)
          : 'BDT Only',
      sub:
        activeResult.effectiveBdtPerUsd !== null
          ? `per $1 (${activeResult.costBasis})`
          : 'No USD reference set',
      tone: 'emerald' as const,
    },
    {
      label: 'Total Purchase Spend',
      value: formatBdt(summary.totalExpenditureBdt),
      sub: 'Logged transactions',
      tone: 'neutral' as const,
    },
    {
      label: 'Total Payment Charges',
      value: formatBdt(summary.totalChargesBdt),
      sub: 'Cash-out, FX & fees',
      tone: 'red' as const,
    },
    {
      label: 'Total Tax Paid',
      value: formatBdt(summary.totalTaxPaidBdt),
      sub: 'Logged VAT & bank tax',
      tone: 'red' as const,
    },
    {
      label: 'Avg. Effective Rate',
      value:
        summary.averageEffectiveUsdRate !== null
          ? formatBdt(summary.averageEffectiveUsdRate)
          : '—',
      sub: 'Weighted USD spend',
      tone: 'neutral' as const,
    },
    {
      label: 'Expected Catalog Profit',
      value: formatBdt(summary.totalExpectedProfitBdt),
      sub: 'Net across priced items',
      tone: 'emerald' as const,
    },
  ];

  return (
    <section
      aria-label="Financial summary metrics"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
    >
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-lg border border-[var(--border-hairline)] bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(20,20,18,0.03)]"
        >
          <div className="text-[11px] font-medium tracking-tight text-[var(--text-secondary)]">
            {item.label}
          </div>
          <div
            className={`mt-1 text-lg font-semibold tracking-tight tabular-nums ${
              item.tone === 'emerald'
                ? 'text-[var(--accent-emerald)]'
                : item.tone === 'red'
                  ? 'text-[var(--accent-red)]'
                  : 'text-[var(--text-primary)]'
            }`}
          >
            {item.value}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
            {item.sub}
          </div>
        </div>
      ))}
    </section>
  );
}
