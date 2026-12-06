'use client';

import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  CopyPlus,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import { FieldLabel, NumericInput } from './ui/FormControls';
import { TaxAndFeeEnginePanel } from './TaxAndFeeEnginePanel';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_SHORT_LABELS,
} from '@/lib/defaults';
import { buildCalculationSummaryText } from '@/lib/export';
import { formatBdt, formatPct, formatUsd, formatUsdt } from '@/lib/format';
import type {
  BkashCashOutBase,
  GlobalSettings,
  OptionalCurrency,
  PaymentMethodId,
  PaymentProfile,
  RedotPayInputMode,
  SupportedCurrency,
  TaxInclusion,
  TransactionMode,
  TransactionRecord,
  UniversalCalculationResult,
  UniversalCalculatorInput,
} from '@/lib/types';

interface UniversalCalculatorSectionProps {
  calculator: UniversalCalculatorInput;
  result: UniversalCalculationResult;
  settings: GlobalSettings;
  profiles: PaymentProfile[];
  onChange: (
    updater: (prev: UniversalCalculatorInput) => UniversalCalculatorInput
  ) => void;
  onReset: () => void;
  onApplyProfile: (profile: PaymentProfile) => void;
  onSaveTransaction: (tx: TransactionRecord) => void;
}

const METHOD_ORDER: PaymentMethodId[] = [
  'redotpay',
  'bank_card_bdt',
  'bank_card_usd',
  'google_play_bdt',
  'apple_app_store_bdt',
  'custom',
];

const TAX_INCLUSION_OPTIONS: { value: TaxInclusion; label: string }[] = [
  { value: 'included_in_displayed_price', label: 'Included in displayed price' },
  { value: 'added_at_checkout', label: 'Added at checkout' },
  { value: 'added_by_bank', label: 'Added by bank' },
  { value: 'added_by_payment_provider', label: 'Added by payment provider' },
  { value: 'not_applicable', label: 'Not applicable' },
  { value: 'unknown_needs_verification', label: 'Unknown / needs verification' },
];

const CURRENCIES: SupportedCurrency[] = [
  'USD',
  'EUR',
  'GBP',
  'MYR',
  'INR',
  'AED',
  'SAR',
];

export function UniversalCalculatorSection({
  calculator,
  result,
  settings,
  profiles,
  onChange,
  onReset,
  onApplyProfile,
  onSaveTransaction,
}: UniversalCalculatorSectionProps) {
  const [copied, setCopied] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [merchantName, setMerchantName] = useState('');
  const [productName, setProductName] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [txDate, setTxDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [showCurrencyHelper, setShowCurrencyHelper] = useState(false);

  const setMethod = (paymentMethod: PaymentMethodId) => {
    onChange((prev) => ({ ...prev, paymentMethod }));
  };

  const setMode = (mode: TransactionMode) => {
    onChange((prev) => ({ ...prev, mode }));
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildCalculationSummaryText(result));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const buildTransactionFromCurrent = (isDuplicate = false): TransactionRecord => {
    const method = calculator.paymentMethod;
    const rateUsed =
      method === 'redotpay'
        ? calculator.redotpay.usdtBuyRateBdt
        : method === 'bank_card_usd'
          ? calculator.bankCardUsd.bankAppliedExchangeRateBdt
          : method === 'custom' && calculator.custom.amountBasis === 'usd'
            ? calculator.custom.exchangeRateBdt
            : null;

    const nonTaxCharges =
      result.conversionChargesBdt +
      result.cashOutChargesBdt +
      result.sendMoneyFeeBdt +
      result.bankChargesBdt +
      result.cardFeesBdt +
      result.otherChargesBdt;

    return {
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: txDate || new Date().toISOString().slice(0, 10),
      merchant:
        (merchantName.trim() || PAYMENT_METHOD_SHORT_LABELS[method]) +
        (isDuplicate ? ' (Copy)' : ''),
      product: productName.trim() || 'Digital Purchase',
      paymentMethod: method,
      mode: calculator.mode,
      usdAmount: result.merchantUsdAmount,
      usdtDeducted: result.usdtRequired,
      usdtOrUsdRateBdt: rateUsed,
      bdtBaseAmount: result.baseCostBdt,
      totalCostBdt: result.totalAcquisitionCostBdt,
      effectiveUsdRate: result.effectiveBdtPerUsd,
      taxBdt: result.totalTaxBdt,
      otherChargesBdt: Number(nonTaxCharges.toFixed(2)),
      notes: txNotes.trim(),
      breakdownSnapshot: result.breakdown,
      createdAt: new Date().toISOString(),
    };
  };

  const handleSave = () => {
    onSaveTransaction(buildTransactionFromCurrent(false));
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const handleDuplicate = () => {
    onSaveTransaction(buildTransactionFromCurrent(true));
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const applyForeignCurrencyConversion = (
    cur: SupportedCurrency,
    amount: number
  ) => {
    const bdtPerUnit =
      cur === 'USD'
        ? settings.usdBuyRateBdt
        : settings.optionalCurrencyRatesBdt[cur as OptionalCurrency];
    const usdEquivalent =
      cur === 'USD'
        ? amount
        : settings.usdBuyRateBdt > 0
          ? Number(((amount * bdtPerUnit) / settings.usdBuyRateBdt).toFixed(2))
          : 0;
    const bdtEquivalent = Number((amount * bdtPerUnit).toFixed(2));

    onChange((prev) => ({
      ...prev,
      activeCurrency: cur,
      foreignCurrencyAmount: amount,
      redotpay: { ...prev.redotpay, merchantUsdAmount: usdEquivalent },
      bankCardUsd: { ...prev.bankCardUsd, merchantUsdAmount: usdEquivalent },
      bankCardBdt: { ...prev.bankCardBdt, displayedBdtPrice: bdtEquivalent },
      googlePlayBdt: {
        ...prev.googlePlayBdt,
        displayedBdtPrice: bdtEquivalent,
      },
      appleAppStoreBdt: {
        ...prev.appleAppStoreBdt,
        displayedBdtPrice: bdtEquivalent,
      },
      custom: {
        ...prev.custom,
        merchantUsdAmount: usdEquivalent,
        merchantBdtAmount: bdtEquivalent,
      },
    }));
  };

  const renderStoreConfig = (
    key: 'googlePlayBdt' | 'appleAppStoreBdt',
    storeLabel: string
  ) => {
    const cfg = calculator[key];
    const updateStore = (patch: Partial<typeof cfg>) => {
      onChange((prev) => ({
        ...prev,
        [key]: { ...prev[key], ...patch },
      }));
    };

    return (
      <div className="space-y-4">
        <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          Localized BDT billing ({storeLabel}): displayed BDT is NOT converted to USD or hit with FX markup. Store-included VAT is never added a second time.
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <FieldLabel
              label="Displayed Local BDT Price"
              tooltip="The BDT amount shown on the Google Play / App Store checkout screen."
            />
            <NumericInput
              prefix="৳"
              value={cfg.displayedBdtPrice}
              onChange={(v) => updateStore({ displayedBdtPrice: v })}
            />
          </div>
          <div>
            <FieldLabel
              label="Final Charged Amount (Optional)"
              tooltip="If your bank SMS/statement shows an exact final BDT amount charged, enter it here to treat it as authoritative."
            />
            <NumericInput
              prefix="৳"
              nullable
              placeholder="Leave blank if using displayed price"
              value={cfg.finalCheckoutAmountBdt}
              onChange={() => {}}
              onChangeNullable={(v) =>
                updateStore({ finalCheckoutAmountBdt: v })
              }
            />
          </div>
        </div>

        {cfg.finalCheckoutAmountBdt !== null &&
          cfg.finalCheckoutAmountBdt > 0 && (
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={cfg.useFinalCheckoutAsAuthoritative}
                onChange={(e) =>
                  updateStore({
                    useFinalCheckoutAsAuthoritative: e.target.checked,
                  })
                }
                className="h-3.5 w-3.5 accent-[var(--text-primary)]"
              />
              Use final checkout amount as authoritative cost (prevents double-counting taxes/fees)
            </label>
          )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <FieldLabel label="Tax Inclusion Status" />
            <select
              value={cfg.taxInclusion}
              onChange={(e) =>
                updateStore({ taxInclusion: e.target.value as TaxInclusion })
              }
              className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
            >
              {TAX_INCLUSION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel
              label="Separately Shown Tax (BDT)"
              tooltip="Only added if tax inclusion is set to 'Added at checkout' and no authoritative final amount overrides it."
            />
            <NumericInput
              prefix="৳"
              value={cfg.separatelyDisplayedTaxBdt}
              onChange={(v) => updateStore({ separatelyDisplayedTaxBdt: v })}
            />
          </div>
          <div>
            <FieldLabel
              label="Reference USD Value (Optional)"
              tooltip="Optional USD equivalent purely for calculating effective ৳/USD comparison; does NOT trigger FX conversion."
            />
            <NumericInput
              prefix="$"
              nullable
              placeholder="e.g. 20"
              value={cfg.referenceUsdAmount}
              onChange={() => {}}
              onChangeNullable={(v) => updateStore({ referenceUsdAmount: v })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <FieldLabel label="Additional Payment Fee (%)" />
            <NumericInput
              suffix="%"
              value={cfg.additionalPaymentFeePct}
              onChange={(v) => updateStore({ additionalPaymentFeePct: v })}
            />
          </div>
          <div>
            <FieldLabel label="Additional Payment Fixed Fee" />
            <NumericInput
              prefix="৳"
              value={cfg.additionalPaymentFeeFixedBdt}
              onChange={(v) =>
                updateStore({ additionalPaymentFeeFixedBdt: v })
              }
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={cfg.feeAlreadyIncluded}
                onChange={(e) =>
                  updateStore({ feeAlreadyIncluded: e.target.checked })
                }
                className="h-3.5 w-3.5 accent-[var(--text-primary)]"
              />
              Already inside final amount
            </label>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section id="calculator" className="space-y-4">
      {/* Top Toolbar: Payment Method Selector + Mode + Profile Loader */}
      <div className="flex flex-col gap-3 rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Universal USD Cost & Payment Method Calculator
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Select payment channel, enter manual user rates, and inspect every BDT fee before pricing products.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Actual vs Estimated Switch */}
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
              <button
                type="button"
                onClick={() => setMode('actual')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  calculator.mode === 'actual'
                    ? 'bg-white text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Actual Tx
              </button>
              <button
                type="button"
                onClick={() => setMode('estimated')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  calculator.mode === 'estimated'
                    ? 'bg-white text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Estimated
              </button>
            </div>

            {/* Load Saved Profile */}
            <select
              aria-label="Load saved payment profile"
              defaultValue=""
              onChange={(e) => {
                const chosen = profiles.find((p) => p.id === e.target.value);
                if (chosen) onApplyProfile(chosen);
                e.target.value = '';
              }}
              className="h-8 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-primary)]"
            >
              <option value="" disabled>
                Load saved profile…
              </option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowCurrencyHelper((v) => !v)}
              className={`h-8 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                showCurrencyHelper
                  ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-white'
                  : 'border-[var(--border-hairline)] bg-white text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Multi-Currency Helper
            </button>
          </div>
        </div>

        {/* Multi-Currency Conversion Helper */}
        {showCurrencyHelper && (
          <div className="grid grid-cols-1 gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-3">
            <div>
              <FieldLabel
                label="Foreign Currency"
                hint="User-entered rates"
              />
              <select
                value={calculator.activeCurrency}
                onChange={(e) =>
                  applyForeignCurrencyConversion(
                    e.target.value as SupportedCurrency,
                    calculator.foreignCurrencyAmount
                  )
                }
                className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-primary)]"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c} (1 {c} = ৳
                    {c === 'USD'
                      ? settings.usdBuyRateBdt
                      : settings.optionalCurrencyRatesBdt[
                          c as OptionalCurrency
                        ]}
                    )
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel
                label={`Amount in ${calculator.activeCurrency}`}
              />
              <NumericInput
                prefix={calculator.activeCurrency}
                value={calculator.foreignCurrencyAmount}
                onChange={(v) =>
                  applyForeignCurrencyConversion(calculator.activeCurrency, v)
                }
              />
            </div>
            <div className="flex flex-col justify-end">
              <div className="rounded-md border border-[var(--border-hairline)] bg-white px-3 py-2 text-xs">
                <span className="text-[var(--text-muted)]">
                  Reference USD Equiv:{' '}
                </span>
                <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatUsd(calculator.redotpay.merchantUsdAmount)}
                </span>
                <span className="mx-1.5 text-[var(--border-strong)]">|</span>
                <span className="text-[var(--text-muted)]">BDT: </span>
                <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatBdt(calculator.bankCardBdt.displayedBdtPrice)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Payment Method Segmented Selector */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {METHOD_ORDER.map((methodId) => {
            const active = calculator.paymentMethod === methodId;
            return (
              <button
                key={methodId}
                type="button"
                onClick={() => setMethod(methodId)}
                className={`rounded-md border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-white'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {PAYMENT_METHOD_SHORT_LABELS[methodId]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 12-Col Grid: Left Inputs (7 cols) + Right Real USD Rate & Breakdown (5 cols) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Active Payment Method Config + Universal Tax Engine */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]">
            <div className="mb-3 flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                {PAYMENT_METHOD_LABELS[calculator.paymentMethod]}
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">
                User-entered rates · Instant recalculation
              </span>
            </div>

            {/* 1. REDOTPAY */}
            {calculator.paymentMethod === 'redotpay' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    Calculation Direction
                  </span>
                  <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-white p-0.5">
                    {(
                      [
                        { id: 'by_usd', label: 'By Merchant USD' },
                        { id: 'by_bdt', label: 'Buy by BDT Amount (৳)' },
                      ] as { id: RedotPayInputMode; label: string }[]
                    ).map((opt) => {
                      const active =
                        (calculator.redotpay.inputMode ?? 'by_usd') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChange((prev) => ({
                              ...prev,
                              redotpay: {
                                ...prev.redotpay,
                                inputMode: opt.id,
                              },
                            }))
                          }
                          className={`rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[var(--text-primary)] text-white'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {calculator.redotpay.inputMode === 'by_bdt' ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <FieldLabel
                        label="BDT Amount to Spend"
                        tooltip="Your BDT purchase amount (e.g., ৳500) to convert into USDT/Dollar at the rate below."
                      />
                      <NumericInput
                        prefix="৳"
                        value={calculator.redotpay.bdtPurchaseAmount ?? 500}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: {
                              ...prev.redotpay,
                              bdtPurchaseAmount: v,
                            },
                          }))
                        }
                      />
                    </div>
                    <div>
                      <FieldLabel
                        label="USDT / Dollar Rate"
                        hint="User-entered"
                        tooltip="Rate per $1 / 1 USDT in BDT (e.g., ৳133 -> 500 / 133 = 3.76 USDT)."
                      />
                      <NumericInput
                        prefix="৳"
                        value={calculator.redotpay.usdtBuyRateBdt}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: { ...prev.redotpay, usdtBuyRateBdt: v },
                          }))
                        }
                      />
                    </div>
                    <div>
                      <FieldLabel
                        label="RedotPay Spend Spread"
                        tooltip="Set to 0% for pure USDT value received; set to 1% if converting USDT to a USD merchant purchase."
                      />
                      <NumericInput
                        suffix="%"
                        value={calculator.redotpay.redotPayConversionFeePct}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: {
                              ...prev.redotpay,
                              redotPayConversionFeePct: v,
                            },
                          }))
                        }
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <FieldLabel
                        label="Merchant Purchase (USD)"
                        tooltip="Sticker price charged by the international merchant in USD."
                      />
                      <NumericInput
                        prefix="$"
                        value={calculator.redotpay.merchantUsdAmount}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: {
                              ...prev.redotpay,
                              merchantUsdAmount: v,
                            },
                          }))
                        }
                      />
                    </div>

                    {calculator.mode === 'actual' ? (
                      <div>
                        <FieldLabel
                          label="Actual USDT Deducted"
                          tooltip="Exact USDT deducted by RedotPay (e.g., 20.20 USDT for a $20.00 purchase)."
                        />
                        <NumericInput
                          suffix="USDT"
                          value={calculator.redotpay.actualUsdtDeducted}
                          onChange={(v) =>
                            onChange((prev) => ({
                              ...prev,
                              redotpay: {
                                ...prev.redotpay,
                                actualUsdtDeducted: v,
                              },
                            }))
                          }
                        />
                      </div>
                    ) : (
                      <div>
                        <FieldLabel
                          label="RedotPay Conversion Fee"
                          tooltip="Estimated RedotPay conversion percentage (1% = 1.01x factor)."
                        />
                        <NumericInput
                          suffix="%"
                          value={calculator.redotpay.redotPayConversionFeePct}
                          onChange={(v) =>
                            onChange((prev) => ({
                              ...prev,
                              redotpay: {
                                ...prev.redotpay,
                                redotPayConversionFeePct: v,
                              },
                            }))
                          }
                        />
                      </div>
                    )}

                    <div>
                      <FieldLabel
                        label="USDT Acquisition Rate"
                        hint="User-entered"
                        tooltip="Your actual cost per 1 USDT in Bangladeshi Taka."
                      />
                      <NumericInput
                        prefix="৳"
                        value={calculator.redotpay.usdtBuyRateBdt}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: { ...prev.redotpay, usdtBuyRateBdt: v },
                          }))
                        }
                      />
                    </div>
                  </div>
                )}

                {/* Funding & bKash Fees */}
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)]">
                      bKash Funding & Additional Charges
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      {calculator.redotpay.inputMode === 'by_bdt' && (
                        <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                          <input
                            type="checkbox"
                            checked={Boolean(
                              calculator.redotpay.deductChargesFromBdtBudget
                            )}
                            onChange={(e) =>
                              onChange((prev) => ({
                                ...prev,
                                redotpay: {
                                  ...prev.redotpay,
                                  deductChargesFromBdtBudget: e.target.checked,
                                },
                              }))
                            }
                            className="h-3.5 w-3.5 accent-[var(--text-primary)]"
                          />
                          Deduct charges from BDT budget
                        </label>
                      )}
                      <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={calculator.redotpay.applySendMoneyFee}
                          onChange={(e) =>
                            onChange((prev) => ({
                              ...prev,
                              redotpay: {
                                ...prev.redotpay,
                                applySendMoneyFee: e.target.checked,
                              },
                            }))
                          }
                          className="h-3.5 w-3.5 accent-[var(--text-primary)]"
                        />
                        Include Send Money Fee (
                        {formatBdt(calculator.redotpay.bkashSendMoneyFeeBdt)})
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <FieldLabel
                        label="bKash Cash-Out (%)"
                        tooltip="Agent cash-out percentage (default example: 1.85%)."
                      />
                      <NumericInput
                        suffix="%"
                        value={calculator.redotpay.bkashCashOutPct}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: {
                              ...prev.redotpay,
                              bkashCashOutPct: v,
                            },
                          }))
                        }
                      />
                    </div>
                    <div>
                      <FieldLabel label="Cash-Out Fixed Charge" />
                      <NumericInput
                        prefix="৳"
                        value={calculator.redotpay.bkashCashOutFixedBdt}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: {
                              ...prev.redotpay,
                              bkashCashOutFixedBdt: v,
                            },
                          }))
                        }
                      />
                    </div>
                    <div>
                      <FieldLabel
                        label="Cash-Out Base"
                        tooltip="Choose whether cash-out applies to USDT cost alone, USDT + Send Money, or none."
                      />
                      <select
                        value={calculator.redotpay.bkashCashOutBase}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: {
                              ...prev.redotpay,
                              bkashCashOutBase: e.target
                                .value as BkashCashOutBase,
                            },
                          }))
                        }
                        className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
                      >
                        <option value="usdt_cost">USDT Cost Base</option>
                        <option value="usdt_plus_send_money">
                          USDT + Send Money
                        </option>
                        <option value="none">No Cash-Out</option>
                      </select>
                    </div>
                    <div>
                      <FieldLabel label="Send Money Fee (BDT)" />
                      <NumericInput
                        prefix="৳"
                        value={calculator.redotpay.bkashSendMoneyFeeBdt}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: {
                              ...prev.redotpay,
                              bkashSendMoneyFeeBdt: v,
                            },
                          }))
                        }
                      />
                    </div>
                    <div>
                      <FieldLabel label="Network / Card Charge" />
                      <NumericInput
                        prefix="৳"
                        value={calculator.redotpay.additionalNetworkChargeBdt}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: {
                              ...prev.redotpay,
                              additionalNetworkChargeBdt: v,
                            },
                          }))
                        }
                      />
                    </div>
                    <div>
                      <FieldLabel label="Other Fixed Charges" />
                      <NumericInput
                        prefix="৳"
                        value={calculator.redotpay.otherFixedChargesBdt}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            redotpay: {
                              ...prev.redotpay,
                              otherFixedChargesBdt: v,
                            },
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. BANK CARD — BDT BILLING */}
            {calculator.paymentMethod === 'bank_card_bdt' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <FieldLabel
                      label="Merchant Displayed BDT"
                      tooltip="Localized BDT price displayed by merchant. No USD conversion is applied."
                    />
                    <NumericInput
                      prefix="৳"
                      value={calculator.bankCardBdt.displayedBdtPrice}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardBdt: {
                            ...prev.bankCardBdt,
                            displayedBdtPrice: v,
                          },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel
                      label="Final Bank-Charged BDT"
                      tooltip="Optional authoritative total from bank SMS/statement. Overrides displayed price + included taxes."
                    />
                    <NumericInput
                      prefix="৳"
                      nullable
                      placeholder="Optional final amount"
                      value={calculator.bankCardBdt.finalCheckoutAmountBdt}
                      onChange={() => {}}
                      onChangeNullable={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardBdt: {
                            ...prev.bankCardBdt,
                            finalCheckoutAmountBdt: v,
                          },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel
                      label="Reference USD (Optional)"
                      tooltip="For comparing effective ৳/USD only—does NOT convert BDT to USD."
                    />
                    <NumericInput
                      prefix="$"
                      nullable
                      placeholder="e.g. 20"
                      value={calculator.bankCardBdt.referenceUsdAmount}
                      onChange={() => {}}
                      onChangeNullable={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardBdt: {
                            ...prev.bankCardBdt,
                            referenceUsdAmount: v,
                          },
                        }))
                      }
                    />
                  </div>
                </div>

                {calculator.bankCardBdt.finalCheckoutAmountBdt !== null &&
                  calculator.bankCardBdt.finalCheckoutAmountBdt > 0 && (
                    <label className="flex items-center gap-2 rounded-md border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-bg)] px-3 py-2 text-xs font-medium text-[var(--accent-emerald)]">
                      <input
                        type="checkbox"
                        checked={
                          calculator.bankCardBdt.useFinalCheckoutAsAuthoritative
                        }
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            bankCardBdt: {
                              ...prev.bankCardBdt,
                              useFinalCheckoutAsAuthoritative: e.target.checked,
                            },
                          }))
                        }
                        className="h-3.5 w-3.5 accent-[var(--accent-emerald)]"
                      />
                      Authoritative final bank-charged amount active — included taxes/charges will not be double-counted.
                    </label>
                  )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel label="VAT Rate (%)" />
                    <NumericInput
                      suffix="%"
                      value={calculator.bankCardBdt.vatPct}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardBdt: { ...prev.bankCardBdt, vatPct: v },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel label="VAT Treatment" />
                    <select
                      value={calculator.bankCardBdt.vatTreatment}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardBdt: {
                            ...prev.bankCardBdt,
                            vatTreatment: e.target.value as TaxInclusion,
                          },
                        }))
                      }
                      className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
                    >
                      {TAX_INCLUSION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <FieldLabel label="Additional Tax (%)" />
                    <NumericInput
                      suffix="%"
                      value={calculator.bankCardBdt.taxPct}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardBdt: { ...prev.bankCardBdt, taxPct: v },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel label="Additional Tax Treatment" />
                    <select
                      value={calculator.bankCardBdt.taxTreatment}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardBdt: {
                            ...prev.bankCardBdt,
                            taxTreatment: e.target.value as TaxInclusion,
                          },
                        }))
                      }
                      className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
                    >
                      {TAX_INCLUSION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 sm:grid-cols-3">
                  <div>
                    <FieldLabel label="Bank Processing (BDT)" />
                    <NumericInput
                      prefix="৳"
                      value={calculator.bankCardBdt.bankProcessingChargeBdt}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardBdt: {
                            ...prev.bankCardBdt,
                            bankProcessingChargeBdt: v,
                          },
                        }))
                      }
                    />
                    <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={
                          calculator.bankCardBdt.bankProcessingAlreadyIncluded
                        }
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            bankCardBdt: {
                              ...prev.bankCardBdt,
                              bankProcessingAlreadyIncluded: e.target.checked,
                            },
                          }))
                        }
                      />
                      In final amount
                    </label>
                  </div>

                  <div>
                    <FieldLabel label="Card Fee (% + Fixed)" />
                    <div className="grid grid-cols-2 gap-1.5">
                      <NumericInput
                        suffix="%"
                        value={calculator.bankCardBdt.cardTransactionFeePct}
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            bankCardBdt: {
                              ...prev.bankCardBdt,
                              cardTransactionFeePct: v,
                            },
                          }))
                        }
                      />
                      <NumericInput
                        prefix="৳"
                        value={
                          calculator.bankCardBdt.cardTransactionFeeFixedBdt
                        }
                        onChange={(v) =>
                          onChange((prev) => ({
                            ...prev,
                            bankCardBdt: {
                              ...prev.bankCardBdt,
                              cardTransactionFeeFixedBdt: v,
                            },
                          }))
                        }
                      />
                    </div>
                    <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={calculator.bankCardBdt.cardFeeAlreadyIncluded}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            bankCardBdt: {
                              ...prev.bankCardBdt,
                              cardFeeAlreadyIncluded: e.target.checked,
                            },
                          }))
                        }
                      />
                      In final amount
                    </label>
                  </div>

                  <div>
                    <FieldLabel label="Other Fixed Charges" />
                    <NumericInput
                      prefix="৳"
                      value={calculator.bankCardBdt.otherFixedChargesBdt}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardBdt: {
                            ...prev.bankCardBdt,
                            otherFixedChargesBdt: v,
                          },
                        }))
                      }
                    />
                    <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={
                          calculator.bankCardBdt.otherChargesAlreadyIncluded
                        }
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            bankCardBdt: {
                              ...prev.bankCardBdt,
                              otherChargesAlreadyIncluded: e.target.checked,
                            },
                          }))
                        }
                      />
                      In final amount
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* 3. BANK CARD — USD BILLING */}
            {calculator.paymentMethod === 'bank_card_usd' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <FieldLabel label="Merchant USD Price" />
                    <NumericInput
                      prefix="$"
                      value={calculator.bankCardUsd.merchantUsdAmount}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardUsd: {
                            ...prev.bankCardUsd,
                            merchantUsdAmount: v,
                          },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel
                      label="Bank Applied Exchange Rate"
                      hint="User-entered"
                      tooltip="BC selling / card settlement rate applied by your bank."
                    />
                    <NumericInput
                      prefix="৳"
                      value={calculator.bankCardUsd.bankAppliedExchangeRateBdt}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardUsd: {
                            ...prev.bankCardUsd,
                            bankAppliedExchangeRateBdt: v,
                          },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel
                      label="Foreign Currency Markup (%)"
                      tooltip="Bank FX conversion spread / markup percentage (e.g., 2%–3.5%)."
                    />
                    <NumericInput
                      suffix="%"
                      value={calculator.bankCardUsd.fxMarkupPct}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardUsd: {
                            ...prev.bankCardUsd,
                            fxMarkupPct: v,
                          },
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <FieldLabel
                      label="VAT on Markup (%)"
                      tooltip="Only applied when enabled below. Never forced automatically."
                    />
                    <NumericInput
                      suffix="%"
                      disabled={!calculator.bankCardUsd.vatOnMarkupEnabled}
                      value={calculator.bankCardUsd.vatOnMarkupPct}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardUsd: {
                            ...prev.bankCardUsd,
                            vatOnMarkupPct: v,
                          },
                        }))
                      }
                    />
                    <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={calculator.bankCardUsd.vatOnMarkupEnabled}
                        onChange={(e) =>
                          onChange((prev) => ({
                            ...prev,
                            bankCardUsd: {
                              ...prev.bankCardUsd,
                              vatOnMarkupEnabled: e.target.checked,
                            },
                          }))
                        }
                      />
                      Apply VAT on FX markup
                    </label>
                  </div>

                  <div>
                    <FieldLabel
                      label="Transaction Tax / VAT (%)"
                      tooltip="Configurable transaction-level VAT/tax; if Unknown, ৳0.00 is added instead of assuming 15%."
                    />
                    <NumericInput
                      suffix="%"
                      value={calculator.bankCardUsd.transactionTaxPct}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardUsd: {
                            ...prev.bankCardUsd,
                            transactionTaxPct: v,
                          },
                        }))
                      }
                    />
                  </div>

                  <div>
                    <FieldLabel label="Transaction Tax Treatment" />
                    <select
                      value={calculator.bankCardUsd.transactionTaxTreatment}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardUsd: {
                            ...prev.bankCardUsd,
                            transactionTaxTreatment: e.target
                              .value as TaxInclusion,
                          },
                        }))
                      }
                      className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
                    >
                      {TAX_INCLUSION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <FieldLabel label="Card Processing Fee (%)" />
                    <NumericInput
                      suffix="%"
                      value={calculator.bankCardUsd.cardProcessingFeePct}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardUsd: {
                            ...prev.bankCardUsd,
                            cardProcessingFeePct: v,
                          },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel label="Card Fixed Fee (BDT)" />
                    <NumericInput
                      prefix="৳"
                      value={calculator.bankCardUsd.cardProcessingFeeFixedBdt}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardUsd: {
                            ...prev.bankCardUsd,
                            cardProcessingFeeFixedBdt: v,
                          },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel label="Other Fixed Charges" />
                    <NumericInput
                      prefix="৳"
                      value={calculator.bankCardUsd.otherChargesBdt}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          bankCardUsd: {
                            ...prev.bankCardUsd,
                            otherChargesBdt: v,
                          },
                        }))
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 4. GOOGLE PLAY BDT */}
            {calculator.paymentMethod === 'google_play_bdt' &&
              renderStoreConfig('googlePlayBdt', 'Google Play')}

            {/* 5. APPLE APP STORE BDT */}
            {calculator.paymentMethod === 'apple_app_store_bdt' &&
              renderStoreConfig('appleAppStoreBdt', 'Apple App Store')}

            {/* 6. CUSTOM PAYMENT METHOD */}
            {calculator.paymentMethod === 'custom' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <FieldLabel label="Channel Name" />
                    <input
                      type="text"
                      value={calculator.custom.methodLabel}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          custom: {
                            ...prev.custom,
                            methodLabel: e.target.value,
                          },
                        }))
                      }
                      className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-sm font-medium text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <FieldLabel label="Billing Currency Basis" />
                    <select
                      value={calculator.custom.amountBasis}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          custom: {
                            ...prev.custom,
                            amountBasis: e.target.value as 'usd' | 'bdt',
                          },
                        }))
                      }
                      className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-primary)]"
                    >
                      <option value="usd">USD Billed Channel</option>
                      <option value="bdt">BDT Billed Channel</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {calculator.custom.amountBasis === 'usd' ? (
                    <>
                      <div>
                        <FieldLabel label="Merchant Amount (USD)" />
                        <NumericInput
                          prefix="$"
                          value={calculator.custom.merchantUsdAmount}
                          onChange={(v) =>
                            onChange((prev) => ({
                              ...prev,
                              custom: {
                                ...prev.custom,
                                merchantUsdAmount: v,
                              },
                            }))
                          }
                        />
                      </div>
                      <div>
                        <FieldLabel label="Exchange Rate (BDT)" />
                        <NumericInput
                          prefix="৳"
                          value={calculator.custom.exchangeRateBdt}
                          onChange={(v) =>
                            onChange((prev) => ({
                              ...prev,
                              custom: {
                                ...prev.custom,
                                exchangeRateBdt: v,
                              },
                            }))
                          }
                        />
                      </div>
                      <div>
                        <FieldLabel label="Conversion Markup (%)" />
                        <NumericInput
                          suffix="%"
                          value={calculator.custom.conversionMarkupPct}
                          onChange={(v) =>
                            onChange((prev) => ({
                              ...prev,
                              custom: {
                                ...prev.custom,
                                conversionMarkupPct: v,
                              },
                            }))
                          }
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <FieldLabel label="Merchant Amount (BDT)" />
                        <NumericInput
                          prefix="৳"
                          value={calculator.custom.merchantBdtAmount}
                          onChange={(v) =>
                            onChange((prev) => ({
                              ...prev,
                              custom: {
                                ...prev.custom,
                                merchantBdtAmount: v,
                              },
                            }))
                          }
                        />
                      </div>
                      <div>
                        <FieldLabel label="Reference USD (Optional)" />
                        <NumericInput
                          prefix="$"
                          nullable
                          value={calculator.custom.referenceUsdAmount}
                          onChange={() => {}}
                          onChangeNullable={(v) =>
                            onChange((prev) => ({
                              ...prev,
                              custom: {
                                ...prev.custom,
                                referenceUsdAmount: v,
                              },
                            }))
                          }
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <div>
                    <FieldLabel label="Fee (%)" />
                    <NumericInput
                      suffix="%"
                      value={calculator.custom.percentageFeePct}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          custom: {
                            ...prev.custom,
                            percentageFeePct: v,
                          },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel label="Fixed Fee (BDT)" />
                    <NumericInput
                      prefix="৳"
                      value={calculator.custom.fixedFeeBdt}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          custom: { ...prev.custom, fixedFeeBdt: v },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel label="Tax Rate (%)" />
                    <NumericInput
                      suffix="%"
                      value={calculator.custom.taxPct}
                      onChange={(v) =>
                        onChange((prev) => ({
                          ...prev,
                          custom: { ...prev.custom, taxPct: v },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <FieldLabel label="Tax Treatment" />
                    <select
                      value={calculator.custom.taxTreatment}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          custom: {
                            ...prev.custom,
                            taxTreatment: e.target.value as TaxInclusion,
                          },
                        }))
                      }
                      className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
                    >
                      {TAX_INCLUSION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Universal Tax & Fee Engine */}
          <TaxAndFeeEnginePanel
            extraTaxes={calculator.extraTaxes}
            extraFees={calculator.extraFees}
            onChangeTaxes={(extraTaxes) =>
              onChange((prev) => ({ ...prev, extraTaxes }))
            }
            onChangeFees={(extraFees) =>
              onChange((prev) => ({ ...prev, extraFees }))
            }
          />
        </div>

        {/* Right: Sticky Output & Line-Item Breakdown */}
        <div className="lg:col-span-5">
          <div className="sticky top-4 space-y-4 rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]">
            {/* Hero Result: MY REAL USD RATE */}
            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  My Real USD Rate
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    result.costBasis === 'actual'
                      ? 'border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-bg)] text-[var(--accent-emerald)]'
                      : 'border border-[var(--accent-amber-border)] bg-[var(--accent-amber-bg)] text-[var(--accent-amber)]'
                  }`}
                >
                  {result.costBasis}
                </span>
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-3">
                <div className="text-2xl font-bold tracking-tight text-[var(--accent-emerald)] tabular-nums">
                  {result.effectiveBdtPerUsd !== null
                    ? `${formatBdt(result.effectiveBdtPerUsd)} / USD`
                    : formatBdt(result.totalAcquisitionCostBdt)}
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Total Acquisition Cost
                  </div>
                  <div className="text-base font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatBdt(result.totalAcquisitionCostBdt)}
                  </div>
                </div>
              </div>

              {result.paymentMethod === 'redotpay' &&
                result.totalBeforeBkashFeesBdt !== null && (
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--border-hairline)] pt-2.5 text-[11px]">
                    <div>
                      <div className="text-[var(--text-muted)]">
                        {calculator.redotpay.inputMode === 'by_bdt'
                          ? 'USDT Received'
                          : 'USDT Needed'}
                      </div>
                      <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatUsdt(result.usdtRequired)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--text-muted)]">
                        {calculator.redotpay.inputMode === 'by_bdt'
                          ? 'USD Value'
                          : 'Factor'}
                      </div>
                      <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {calculator.redotpay.inputMode === 'by_bdt'
                          ? formatUsd(result.merchantUsdAmount)
                          : `${result.effectiveConversionFactor?.toFixed(4)}x`}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--text-muted)]">
                        Before bKash
                      </div>
                      <div className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatBdt(result.totalBeforeBkashFeesBdt)}
                      </div>
                    </div>
                  </div>
                )}
            </div>

            {/* Warnings */}
            {result.warnings.length > 0 && (
              <div className="space-y-1.5 rounded-md border border-[var(--accent-amber-border)] bg-[var(--accent-amber-bg)] p-3 text-xs text-[var(--accent-amber)]">
                {result.warnings.map((w, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Breakdown Table */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Transaction Cost Breakdown
                </h4>
                {result.merchantUsdAmount !== null && (
                  <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums">
                    Base: {formatUsd(result.merchantUsdAmount)}
                  </span>
                )}
              </div>

              <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)]">
                {result.breakdown.map((line) => (
                  <div
                    key={line.id}
                    className="flex items-start justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                        <span className="truncate">{line.label}</span>
                        {line.isEstimate && (
                          <span className="rounded bg-[var(--accent-amber-bg)] px-1 py-0.5 text-[9px] font-semibold text-[var(--accent-amber)]">
                            EST
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {line.formulaNote}
                      </div>
                    </div>
                    <div
                      className={`shrink-0 font-semibold tabular-nums ${
                        line.isIncludedOnly
                          ? 'text-[var(--text-muted)] line-through decoration-dotted'
                          : line.group === 'base'
                            ? 'text-[var(--text-primary)]'
                            : 'text-[var(--accent-red)]'
                      }`}
                    >
                      {line.isIncludedOnly
                        ? formatBdt(line.amountBdt)
                        : line.group === 'base'
                          ? formatBdt(line.amountBdt)
                          : `+${formatBdt(line.amountBdt)}`}
                    </div>
                  </div>
                ))}

                <div className="flex items-center justify-between bg-[var(--bg-canvas)] px-3 py-2.5 text-xs font-semibold">
                  <span className="text-[var(--text-primary)]">
                    Total Acquisition Cost
                  </span>
                  <span className="text-sm text-[var(--text-primary)] tabular-nums">
                    {formatBdt(result.totalAcquisitionCostBdt)}
                  </span>
                </div>
              </div>

              {/* Compact Cost Ratios */}
              {result.baseCostBdt > 0 && (
                <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>
                    Fee & Tax Overhead:{' '}
                    <strong className="text-[var(--accent-red)] tabular-nums">
                      {formatPct(
                        ((result.totalAcquisitionCostBdt - result.baseCostBdt) /
                          result.baseCostBdt) *
                          100
                      )}
                    </strong>
                  </span>
                  {result.totalTaxBdt > 0 && (
                    <span>
                      Total Tax:{' '}
                      <strong className="text-[var(--text-primary)] tabular-nums">
                        {formatBdt(result.totalTaxBdt)}
                      </strong>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Save / Copy / Duplicate / Reset */}
            <div className="space-y-2.5 border-t border-[var(--border-hairline)] pt-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  placeholder="Merchant (e.g. Anthropic)"
                  className="h-8 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Product (e.g. Claude Pro)"
                  className="h-8 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="h-8 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  placeholder="Optional note"
                  className="h-8 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-[var(--text-primary)] px-2.5 text-xs font-medium text-white hover:opacity-90"
                >
                  {savedToast ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      Save
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDuplicate}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onReset}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
