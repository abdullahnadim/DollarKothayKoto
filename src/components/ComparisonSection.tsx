'use client';

import { useMemo, useState } from 'react';
import { FieldLabel, NumericInput } from './ui/FormControls';
import { comparePaymentMethods } from '@/lib/calculations';
import { formatBdt, formatPct, formatUsd } from '@/lib/format';
import type { UniversalCalculatorInput } from '@/lib/types';

interface ComparisonSectionProps {
  calculator: UniversalCalculatorInput;
}

export function ComparisonSection({ calculator }: ComparisonSectionProps) {
  const [compareUsd, setCompareUsd] = useState<number>(20);
  const [bankCardBdtQuote, setBankCardBdtQuote] = useState<number | null>(null);
  const [googlePlayBdtQuote, setGooglePlayBdtQuote] = useState<number | null>(
    null
  );
  const [appleAppStoreBdtQuote, setAppleAppStoreBdtQuote] = useState<
    number | null
  >(null);

  const rows = useMemo(
    () =>
      comparePaymentMethods(compareUsd, calculator, {
        bankCardBdtDisplayed: bankCardBdtQuote,
        googlePlayBdtDisplayed: googlePlayBdtQuote,
        appleAppStoreBdtDisplayed: appleAppStoreBdtQuote,
      }),
    [
      compareUsd,
      calculator,
      bankCardBdtQuote,
      googlePlayBdtQuote,
      appleAppStoreBdtQuote,
    ]
  );

  const comparableRows = rows.filter((r) => r.comparable);
  const lowest = comparableRows.find((r) => r.isLowest);
  const highest = comparableRows.find((r) => r.isHighest);
  const spreadBdt =
    lowest?.totalCostBdt !== null &&
    lowest?.totalCostBdt !== undefined &&
    highest?.totalCostBdt !== null &&
    highest?.totalCostBdt !== undefined
      ? highest.totalCostBdt - lowest.totalCostBdt
      : null;

  return (
    <section
      id="comparison"
      className="rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Payment Method Comparison
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Compare channels side by side for a single purchase. Local BDT channels are only compared when you enter a matching merchant BDT quote.
          </p>
        </div>

        {lowest && highest && spreadBdt !== null && (
          <div className="rounded-md border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-bg)] px-3 py-1.5 text-xs">
            <span className="font-medium text-[var(--accent-emerald)]">
              Best channel: {lowest.label}
            </span>
            <span className="mx-1.5 text-[var(--accent-emerald)]/60">·</span>
            <span className="text-[var(--text-primary)] tabular-nums">
              Saves {formatBdt(spreadBdt)} (
              {formatPct(lowest.savingsVsHighestPct)}) vs {highest.label}
            </span>
          </div>
        )}
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <FieldLabel label="Purchase Amount (USD)" />
          <NumericInput
            prefix="$"
            value={compareUsd}
            onChange={setCompareUsd}
          />
        </div>
        <div>
          <FieldLabel
            label="Bank Card BDT Quote (Optional)"
            tooltip="Enter the merchant's local BDT checkout price if available for this exact product."
          />
          <NumericInput
            prefix="৳"
            nullable
            placeholder="Leave blank to exclude"
            value={bankCardBdtQuote}
            onChange={() => {}}
            onChangeNullable={setBankCardBdtQuote}
          />
        </div>
        <div>
          <FieldLabel
            label="Google Play BDT Quote (Optional)"
            tooltip="Enter the localized Google Play BDT price if available."
          />
          <NumericInput
            prefix="৳"
            nullable
            placeholder="Leave blank to exclude"
            value={googlePlayBdtQuote}
            onChange={() => {}}
            onChangeNullable={setGooglePlayBdtQuote}
          />
        </div>
        <div>
          <FieldLabel
            label="App Store BDT Quote (Optional)"
            tooltip="Enter the localized Apple App Store BDT price if available."
          />
          <NumericInput
            prefix="৳"
            nullable
            placeholder="Leave blank to exclude"
            value={appleAppStoreBdtQuote}
            onChange={() => {}}
            onChangeNullable={setAppleAppStoreBdtQuote}
          />
        </div>
      </div>

      <div className="mt-4 overflow-x-auto rounded-md border border-[var(--border-hairline)]">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead className="bg-[var(--bg-canvas)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <tr className="border-b border-[var(--border-hairline)]">
              <th className="px-3.5 py-2.5">Payment Method</th>
              <th className="px-3.5 py-2.5">Basis</th>
              <th className="px-3.5 py-2.5 text-right">Charges & Tax</th>
              <th className="px-3.5 py-2.5 text-right">Total BDT Cost</th>
              <th className="px-3.5 py-2.5 text-right">Effective USD Rate</th>
              <th className="px-3.5 py-2.5 text-right">Diff vs Lowest</th>
              <th className="px-3.5 py-2.5 text-right">Savings vs Highest</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {rows.map((row) => (
              <tr
                key={row.paymentMethod}
                className={
                  row.isLowest
                    ? 'bg-[var(--accent-emerald-bg)]/45'
                    : row.isHighest
                      ? 'bg-[var(--accent-red-bg)]/45'
                      : 'bg-white'
                }
              >
                <td className="px-3.5 py-2.5 font-medium text-[var(--text-primary)]">
                  <div className="flex items-center gap-2">
                    <span>{row.label}</span>
                    {row.isLowest && (
                      <span className="rounded border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-emerald)]">
                        Lowest Cost
                      </span>
                    )}
                    {row.isHighest && (
                      <span className="rounded border border-[var(--accent-red-border)] bg-[var(--accent-red-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-red)]">
                        Highest Cost
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-3.5 py-2.5">
                  {row.comparable ? (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        row.costBasis === 'actual'
                          ? 'bg-[var(--accent-emerald-bg)] text-[var(--accent-emerald)]'
                          : 'bg-[var(--accent-amber-bg)] text-[var(--accent-amber)]'
                      }`}
                    >
                      {row.costBasis}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Not comparable
                    </span>
                  )}
                </td>
                <td className="px-3.5 py-2.5 text-right tabular-nums text-[var(--text-secondary)]">
                  {row.comparable ? (
                    formatBdt(row.totalChargesAndTaxBdt)
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {row.incomparableReason}
                    </span>
                  )}
                </td>
                <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-[var(--text-primary)]">
                  {row.comparable ? formatBdt(row.totalCostBdt) : '—'}
                </td>
                <td className="px-3.5 py-2.5 text-right font-medium tabular-nums text-[var(--text-primary)]">
                  {row.comparable && row.effectiveUsdRate !== null
                    ? formatBdt(row.effectiveUsdRate)
                    : '—'}
                </td>
                <td className="px-3.5 py-2.5 text-right tabular-nums">
                  {row.comparable && row.differenceFromLowestBdt !== null ? (
                    row.differenceFromLowestBdt === 0 ? (
                      <span className="font-semibold text-[var(--accent-emerald)]">
                        Best
                      </span>
                    ) : (
                      <span className="text-[var(--accent-red)]">
                        +{formatBdt(row.differenceFromLowestBdt)}
                      </span>
                    )
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-3.5 py-2.5 text-right tabular-nums text-[var(--accent-emerald)]">
                  {row.comparable && row.savingsVsHighestPct !== null
                    ? formatPct(row.savingsVsHighestPct)
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 text-[11px] text-[var(--text-muted)]">
        Comparing for {formatUsd(compareUsd)} using your active calculator channel fees & tax rules.
      </div>
    </section>
  );
}
