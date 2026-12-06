'use client';

import { RefreshCw, X } from 'lucide-react';
import { FieldLabel, NumericInput } from './ui/FormControls';
import type { GlobalSettings, OptionalCurrency } from '@/lib/types';

interface GlobalSettingsDrawerProps {
  open: boolean;
  settings: GlobalSettings;
  onClose: () => void;
  onChange: (next: GlobalSettings) => void;
  onApplyToCalculator: (next: GlobalSettings) => void;
  onResetAll: () => void;
}

const OPTIONAL_CURRENCIES: OptionalCurrency[] = [
  'EUR',
  'GBP',
  'MYR',
  'INR',
  'AED',
  'SAR',
];

export function GlobalSettingsDrawer({
  open,
  settings,
  onClose,
  onChange,
  onApplyToCalculator,
  onResetAll,
}: GlobalSettingsDrawerProps) {
  if (!open) return null;

  const updateField = <K extends keyof GlobalSettings>(
    key: K,
    value: GlobalSettings[K]
  ) => {
    onChange({ ...settings, [key]: value });
  };

  const updateOptionalCurrency = (cur: OptionalCurrency, val: number) => {
    onChange({
      ...settings,
      optionalCurrencyRatesBdt: {
        ...settings.optionalCurrencyRatesBdt,
        [cur]: val,
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Global Settings & User-Entered Rates
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              All rates and fees are manually entered and editable—no external or fake live rates are used.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close global settings"
            className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* Currency Config */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Currency Configuration
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <FieldLabel label="Base Currency" />
                <div className="flex h-9 items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)]">
                  BDT (৳ Bangladeshi Taka)
                </div>
              </div>
              <div>
                <FieldLabel label="Primary Target Currency" />
                <div className="flex h-9 items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 text-xs font-semibold text-[var(--text-primary)]">
                  USD ($ US Dollar)
                </div>
              </div>
            </div>
          </div>

          {/* Global USD Acquisition Defaults */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Default USD & Channel Rates
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <FieldLabel
                  label="USD Buy Rate (BDT)"
                  tooltip="User-entered benchmark BDT rate per $1 USD for bank card / reference calculations."
                />
                <NumericInput
                  prefix="৳"
                  value={settings.usdBuyRateBdt}
                  onChange={(v) => updateField('usdBuyRateBdt', v)}
                />
              </div>
              <div>
                <FieldLabel
                  label="USDT Buy Rate (BDT)"
                  tooltip="Your actual P2P / OTC acquisition rate per 1 USDT in BDT."
                />
                <NumericInput
                  prefix="৳"
                  value={settings.usdtBuyRateBdt}
                  onChange={(v) => updateField('usdtBuyRateBdt', v)}
                />
              </div>
              <div>
                <FieldLabel
                  label="RedotPay Conversion Fee"
                  tooltip="Estimated RedotPay USD-to-USDT spread percentage (e.g., 1% = 1.01x factor)."
                />
                <NumericInput
                  suffix="%"
                  value={settings.redotPayConversionFeePct}
                  onChange={(v) => updateField('redotPayConversionFeePct', v)}
                />
              </div>
              <div>
                <FieldLabel
                  label="bKash Cash-Out %"
                  tooltip="Regular agent cash-out percentage (example: 1.85%)."
                />
                <NumericInput
                  suffix="%"
                  value={settings.bkashCashOutPct}
                  onChange={(v) => updateField('bkashCashOutPct', v)}
                />
              </div>
              <div>
                <FieldLabel
                  label="bKash Send Money Fee"
                  tooltip="Fixed Send Money fee when transferring funds (example: ৳10)."
                />
                <NumericInput
                  prefix="৳"
                  value={settings.bkashSendMoneyFeeBdt}
                  onChange={(v) => updateField('bkashSendMoneyFeeBdt', v)}
                />
              </div>
              <div>
                <FieldLabel label="Default Bank Tx Fee" />
                <NumericInput
                  prefix="৳"
                  value={settings.defaultBankTxFeeBdt}
                  onChange={(v) => updateField('defaultBankTxFeeBdt', v)}
                />
              </div>
              <div>
                <FieldLabel label="Default Card Tx Fee %" />
                <NumericInput
                  suffix="%"
                  value={settings.defaultCardTxFeePct}
                  onChange={(v) => updateField('defaultCardTxFeePct', v)}
                />
              </div>
              <div>
                <FieldLabel
                  label="Default Tax Rate %"
                  tooltip="Kept at 0% unless you explicitly set a known default tax rate."
                />
                <NumericInput
                  suffix="%"
                  value={settings.defaultTaxRatePct}
                  onChange={(v) => updateField('defaultTaxRatePct', v)}
                />
              </div>
              <div className="col-span-2">
                <FieldLabel
                  label="Default Business Profit Target %"
                  tooltip="Used as default markup target for new products."
                />
                <NumericInput
                  suffix="%"
                  value={settings.defaultProfitTargetPct}
                  onChange={(v) => updateField('defaultProfitTargetPct', v)}
                />
              </div>
            </div>
          </div>

          {/* Optional Foreign Currencies */}
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Optional Currency Rates (User-Entered BDT)
              </h3>
              <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                Manual Reference
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {OPTIONAL_CURRENCIES.map((cur) => (
                <div key={cur}>
                  <FieldLabel label={`1 ${cur} in BDT`} />
                  <NumericInput
                    prefix="৳"
                    value={settings.optionalCurrencyRatesBdt[cur]}
                    onChange={(v) => updateOptionalCurrency(cur, v)}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-5 py-3.5">
          <button
            type="button"
            onClick={onResetAll}
            className="rounded-md border border-[var(--accent-red-border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--accent-red)] hover:bg-[var(--accent-red-bg)]"
          >
            Reset All App Data
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onApplyToCalculator(settings)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync to Calculator
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-md bg-[var(--text-primary)] px-3.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
