'use client';

import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FieldLabel, NumericInput } from './ui/FormControls';
import type {
  FeeBase,
  FeeItem,
  TaxBase,
  TaxCategory,
  TaxInclusion,
  TaxItem,
} from '@/lib/types';

interface TaxAndFeeEnginePanelProps {
  extraTaxes: TaxItem[];
  extraFees: FeeItem[];
  onChangeTaxes: (taxes: TaxItem[]) => void;
  onChangeFees: (fees: FeeItem[]) => void;
}

const TAX_INCLUSION_OPTIONS: { value: TaxInclusion; label: string }[] = [
  { value: 'included_in_displayed_price', label: 'Included in displayed price' },
  { value: 'added_at_checkout', label: 'Added at checkout' },
  { value: 'added_by_bank', label: 'Added by bank' },
  { value: 'added_by_payment_provider', label: 'Added by payment provider' },
  { value: 'not_applicable', label: 'Not applicable' },
  { value: 'unknown_needs_verification', label: 'Unknown / needs verification' },
];

const TAX_BASE_OPTIONS: { value: TaxBase; label: string }[] = [
  { value: 'product_price', label: 'Product / Base Price' },
  { value: 'payment_processing_fee', label: 'Payment Processing Fee' },
  { value: 'currency_markup', label: 'Currency Conversion Markup' },
  { value: 'card_fee', label: 'Card Fee' },
  { value: 'subtotal_before_tax', label: 'Subtotal Before Tax' },
];

const TAX_CATEGORY_OPTIONS: { value: TaxCategory; label: string }[] = [
  { value: 'supplier_tax', label: 'Supplier Tax / VAT' },
  { value: 'bank_tax', label: 'Bank Tax / VAT' },
  { value: 'provider_tax', label: 'Provider Tax' },
];

const FEE_BASE_OPTIONS: { value: FeeBase; label: string }[] = [
  { value: 'base_bdt', label: 'Base Cost (BDT)' },
  { value: 'merchant_usd_bdt', label: 'Merchant Base Equivalent' },
  { value: 'subtotal', label: 'Running Subtotal' },
];

export function TaxAndFeeEnginePanel({
  extraTaxes,
  extraFees,
  onChangeTaxes,
  onChangeFees,
}: TaxAndFeeEnginePanelProps) {
  const [expanded, setExpanded] = useState(false);

  const addTax = () => {
    const newTax: TaxItem = {
      id: `tax-${Date.now()}`,
      name: 'Custom VAT / Tax',
      mode: 'percentage',
      percentage: 0,
      fixedAmountBdt: 0,
      base: 'product_price',
      inclusion: 'unknown_needs_verification',
      category: 'bank_tax',
      enabled: true,
      isEstimate: true,
    };
    onChangeTaxes([...extraTaxes, newTax]);
    setExpanded(true);
  };

  const addFee = () => {
    const newFee: FeeItem = {
      id: `fee-${Date.now()}`,
      name: 'Additional Charge',
      mode: 'fixed',
      percentage: 0,
      fixedAmountBdt: 0,
      base: 'base_bdt',
      includedInAuthoritativeTotal: false,
      enabled: true,
      isEstimate: false,
    };
    onChangeFees([...extraFees, newFee]);
    setExpanded(true);
  };

  const updateTax = (id: string, patch: Partial<TaxItem>) => {
    onChangeTaxes(
      extraTaxes.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const updateFee = (id: string, patch: Partial<FeeItem>) => {
    onChangeFees(
      extraFees.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const activeCount =
    extraTaxes.filter((t) => t.enabled).length +
    extraFees.filter((f) => f.enabled).length;

  return (
    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]"
        >
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          )}
          Universal Tax & Charge Engine
          {activeCount > 0 && (
            <span className="rounded bg-[var(--text-primary)] px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
              {activeCount} active
            </span>
          )}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={addTax}
            className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-white px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Plus className="h-3 w-3" />
            Add Tax / VAT
          </button>
          <button
            type="button"
            onClick={addFee}
            className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-white px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Plus className="h-3 w-3" />
            Add Custom Fee
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-3 border-t border-[var(--border-hairline)] bg-white p-3.5">
          {extraTaxes.length === 0 && extraFees.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              No custom tax or fee rules added yet. Add rules to model supplier VAT, bank tax on fees, or multi-step charges without double-counting.
            </p>
          ) : null}

          {extraTaxes.map((tax) => (
            <div
              key={tax.id}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={tax.enabled}
                    onChange={(e) =>
                      updateTax(tax.id, { enabled: e.target.checked })
                    }
                    aria-label={`Enable ${tax.name}`}
                    className="h-3.5 w-3.5 accent-[var(--text-primary)]"
                  />
                  <input
                    type="text"
                    value={tax.name}
                    onChange={(e) =>
                      updateTax(tax.id, { name: e.target.value })
                    }
                    className="rounded border border-[var(--border-hairline)] bg-white px-2 py-1 text-xs font-medium text-[var(--text-primary)]"
                  />
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] ring-1 ring-[var(--border-hairline)]">
                    TAX
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={Boolean(tax.isEstimate)}
                      onChange={(e) =>
                        updateTax(tax.id, { isEstimate: e.target.checked })
                      }
                      className="h-3 w-3 accent-[var(--text-primary)]"
                    />
                    Estimate
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeTaxes(extraTaxes.filter((t) => t.id !== tax.id))
                    }
                    aria-label={`Remove ${tax.name}`}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-white hover:text-[var(--accent-red)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <FieldLabel label="Type" />
                  <select
                    value={tax.mode}
                    onChange={(e) =>
                      updateTax(tax.id, {
                        mode: e.target.value as 'percentage' | 'fixed',
                      })
                    }
                    className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed (BDT)</option>
                  </select>
                </div>
                <div>
                  <FieldLabel
                    label={tax.mode === 'percentage' ? 'Rate (%)' : 'Amount (BDT)'}
                  />
                  {tax.mode === 'percentage' ? (
                    <NumericInput
                      suffix="%"
                      value={tax.percentage}
                      onChange={(v) => updateTax(tax.id, { percentage: v })}
                    />
                  ) : (
                    <NumericInput
                      prefix="৳"
                      value={tax.fixedAmountBdt}
                      onChange={(v) =>
                        updateTax(tax.id, { fixedAmountBdt: v })
                      }
                    />
                  )}
                </div>
                <div>
                  <FieldLabel label="Calculation Base" />
                  <select
                    value={tax.base}
                    disabled={tax.mode === 'fixed'}
                    onChange={(e) =>
                      updateTax(tax.id, { base: e.target.value as TaxBase })
                    }
                    className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)] disabled:opacity-50"
                  >
                    {TAX_BASE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <FieldLabel label="Inclusion Treatment" />
                  <select
                    value={tax.inclusion}
                    onChange={(e) =>
                      updateTax(tax.id, {
                        inclusion: e.target.value as TaxInclusion,
                      })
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
                <div>
                  <FieldLabel label="Tax Category" />
                  <select
                    value={tax.category}
                    onChange={(e) =>
                      updateTax(tax.id, {
                        category: e.target.value as TaxCategory,
                      })
                    }
                    className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
                  >
                    {TAX_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}

          {extraFees.map((fee) => (
            <div
              key={fee.id}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={fee.enabled}
                    onChange={(e) =>
                      updateFee(fee.id, { enabled: e.target.checked })
                    }
                    aria-label={`Enable ${fee.name}`}
                    className="h-3.5 w-3.5 accent-[var(--text-primary)]"
                  />
                  <input
                    type="text"
                    value={fee.name}
                    onChange={(e) =>
                      updateFee(fee.id, { name: e.target.value })
                    }
                    className="rounded border border-[var(--border-hairline)] bg-white px-2 py-1 text-xs font-medium text-[var(--text-primary)]"
                  />
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] ring-1 ring-[var(--border-hairline)]">
                    FEE
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={fee.includedInAuthoritativeTotal}
                      onChange={(e) =>
                        updateFee(fee.id, {
                          includedInAuthoritativeTotal: e.target.checked,
                        })
                      }
                      className="h-3 w-3 accent-[var(--text-primary)]"
                    />
                    In final charged amount
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={Boolean(fee.isEstimate)}
                      onChange={(e) =>
                        updateFee(fee.id, { isEstimate: e.target.checked })
                      }
                      className="h-3 w-3 accent-[var(--text-primary)]"
                    />
                    Estimate
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeFees(extraFees.filter((f) => f.id !== fee.id))
                    }
                    aria-label={`Remove ${fee.name}`}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-white hover:text-[var(--accent-red)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <FieldLabel label="Fee Structure" />
                  <select
                    value={fee.mode}
                    onChange={(e) =>
                      updateFee(fee.id, {
                        mode: e.target.value as FeeItem['mode'],
                      })
                    }
                    className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed (BDT)</option>
                    <option value="percentage_plus_fixed">
                      Percentage + Fixed
                    </option>
                  </select>
                </div>
                {fee.mode !== 'fixed' && (
                  <div>
                    <FieldLabel label="Percentage (%)" />
                    <NumericInput
                      suffix="%"
                      value={fee.percentage}
                      onChange={(v) => updateFee(fee.id, { percentage: v })}
                    />
                  </div>
                )}
                {fee.mode !== 'percentage' && (
                  <div>
                    <FieldLabel label="Fixed Amount (BDT)" />
                    <NumericInput
                      prefix="৳"
                      value={fee.fixedAmountBdt}
                      onChange={(v) =>
                        updateFee(fee.id, { fixedAmountBdt: v })
                      }
                    />
                  </div>
                )}
                <div>
                  <FieldLabel label="Fee Base" />
                  <select
                    value={fee.base}
                    disabled={fee.mode === 'fixed'}
                    onChange={(e) =>
                      updateFee(fee.id, { base: e.target.value as FeeBase })
                    }
                    className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)] disabled:opacity-50"
                  >
                    {FEE_BASE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
