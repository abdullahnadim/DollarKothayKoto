import type { SupportedCurrency } from './types';

const bdtFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const usdFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatBdt(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  const sign = amount < 0 ? '-' : '';
  return `${sign}৳${bdtFormatter.format(Math.abs(amount))}`;
}

export function formatUsd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${usdFormatter.format(Math.abs(amount))}`;
}

export function formatCurrencyAmount(
  amount: number | null | undefined,
  currency: SupportedCurrency | 'BDT'
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  if (currency === 'BDT') return formatBdt(amount);
  if (currency === 'USD') return formatUsd(amount);
  return `${currency} ${usdFormatter.format(amount)}`;
}

export function formatRate(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return `৳${bdtFormatter.format(amount)} / USD`;
}

export function formatPct(pct: number | null | undefined, dp = 2): string {
  if (pct === null || pct === undefined || Number.isNaN(pct)) return '—';
  return `${pct.toFixed(dp)}%`;
}

export function formatUsdt(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return `${amount.toFixed(2)} USDT`;
}
