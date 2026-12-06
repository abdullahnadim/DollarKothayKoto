'use client';

import {
  AlertCircle,
  Copy,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmModal } from './ui/ConfirmModal';
import { FieldLabel, InfoTooltip, NumericInput } from './ui/FormControls';
import { calculateProductPricing } from '@/lib/calculations';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_SHORT_LABELS,
} from '@/lib/defaults';
import { formatBdt, formatPct, formatUsd } from '@/lib/format';
import type {
  GlobalSettings,
  PaymentMethodId,
  PriceRoundingRule,
  ProductRecord,
  ProfitType,
  TransactionMode,
  UniversalCalculatorInput,
} from '@/lib/types';

interface ProductPricingSectionProps {
  products: ProductRecord[];
  calculator: UniversalCalculatorInput;
  settings: GlobalSettings;
  onUpsertProduct: (product: ProductRecord) => void;
  onDeleteProduct: (id: string) => void;
}

export function ProductPricingSection({
  products,
  calculator,
  settings,
  onUpsertProduct,
  onDeleteProduct,
}: ProductPricingSectionProps) {
  const [selectedId, setSelectedId] = useState<string>(
    products[0]?.id ?? ''
  );
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ProductRecord | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.supplierMerchant.toLowerCase().includes(q)
    );
  }, [products, search]);

  const activeProduct =
    products.find((p) => p.id === selectedId) ?? products[0] ?? null;

  const updateActive = (patch: Partial<ProductRecord>) => {
    if (!activeProduct) return;
    onUpsertProduct({
      ...activeProduct,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddProduct = () => {
    const newProd: ProductRecord = {
      id: `prod-${Date.now()}`,
      name: 'New Digital Product',
      category: 'Subscriptions',
      supplierMerchant: 'Direct Merchant',
      paymentMethod: calculator.paymentMethod,
      priceBasis: 'USD',
      priceUsd: 10,
      priceBdt: 1280,
      costMode: 'estimated',
      actualTotalCostOverrideBdt: null,
      supplierChargesBdt: 0,
      extraPaymentFeesBdt: 0,
      supplierTaxPct: settings.defaultTaxRatePct,
      supplierTaxIncluded: true,
      profitType: 'percentage',
      fixedProfitBdt: 100,
      profitPct: settings.defaultProfitTargetPct,
      customSellingPriceBdt: 1500,
      minimumProfitBdt: 80,
      desiredMarginPct: settings.defaultProfitTargetPct,
      customerVatPct: 0,
      vatIncludedInSellingPrice: false,
      roundingRule: 'nearest_10',
      customRoundingStep: 10,
      updatedAt: new Date().toISOString(),
    };
    onUpsertProduct(newProd);
    setSelectedId(newProd.id);
  };

  const handleDuplicate = (prod: ProductRecord) => {
    const copy: ProductRecord = {
      ...prod,
      id: `prod-${Date.now()}`,
      name: `${prod.name} (Copy)`,
      updatedAt: new Date().toISOString(),
    };
    onUpsertProduct(copy);
    setSelectedId(copy.id);
  };

  const pricing = useMemo(() => {
    if (!activeProduct) return null;
    return calculateProductPricing(activeProduct, calculator, settings);
  }, [activeProduct, calculator, settings]);

  return (
    <section
      id="pricing"
      className="rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Product Selling-Price & Margin Calculator
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Price digital subscriptions, gift cards, and game credits from real USD/BDT acquisition cost, configurable VAT, and rounding rules.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddProduct}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--text-primary)] px-3 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Product
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Product Catalog List (4 cols) */}
        <div className="flex flex-col rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] lg:col-span-4">
          <div className="border-b border-[var(--border-hairline)] p-2.5">
            <div className="flex h-8 items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-white px-2.5">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products…"
                className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[540px] divide-y divide-[var(--border-hairline)] overflow-y-auto">
            {filteredProducts.map((prod) => {
              const pRes = calculateProductPricing(prod, calculator, settings);
              const isSelected = activeProduct?.id === prod.id;
              return (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => setSelectedId(prod.id)}
                  className={`flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-white ring-1 ring-inset ring-[var(--text-primary)]'
                      : 'hover:bg-white/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {prod.name}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                      {prod.priceBasis === 'USD'
                        ? formatUsd(prod.priceUsd)
                        : formatBdt(prod.priceBdt)}{' '}
                      · {PAYMENT_METHOD_SHORT_LABELS[prod.paymentMethod]}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-xs font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatBdt(pRes.roundedSellingPriceBdt)}
                    </div>
                    <div
                      className={`text-[10px] font-medium tabular-nums ${
                        pRes.netProfitBdt >= 0
                          ? 'text-[var(--accent-emerald)]'
                          : 'text-[var(--accent-red)]'
                      }`}
                    >
                      +{formatBdt(pRes.netProfitBdt)} ({formatPct(pRes.profitMarginPct, 1)})
                    </div>
                  </div>
                </button>
              );
            })}
            {filteredProducts.length === 0 && (
              <div className="p-4 text-center text-xs text-[var(--text-muted)]">
                No matching products.
              </div>
            )}
          </div>
        </div>

        {/* Right: Product Editor + Pricing Output (8 cols) */}
        {activeProduct && pricing ? (
          <div className="space-y-4 lg:col-span-8">
            {/* Header actions for selected product */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {activeProduct.name}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    pricing.isActualCost
                      ? 'bg-[var(--accent-emerald-bg)] text-[var(--accent-emerald)]'
                      : 'bg-[var(--accent-amber-bg)] text-[var(--accent-amber)]'
                  }`}
                >
                  {pricing.isActualCost ? 'Actual Cost' : 'Estimated Cost'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDuplicate(activeProduct)}
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Copy className="h-3 w-3" />
                  Duplicate
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(activeProduct)}
                  className="inline-flex items-center gap-1 rounded border border-[var(--accent-red-border)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--accent-red)] hover:bg-[var(--accent-red-bg)]"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
            </div>

            {/* Product Details & Cost Inputs */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <FieldLabel label="Product Name" />
                <input
                  type="text"
                  value={activeProduct.name}
                  onChange={(e) => updateActive({ name: e.target.value })}
                  className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-primary)]"
                />
              </div>
              <div>
                <FieldLabel label="Category" />
                <input
                  type="text"
                  value={activeProduct.category}
                  onChange={(e) => updateActive({ category: e.target.value })}
                  className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <FieldLabel label="Supplier / Merchant" />
                <input
                  type="text"
                  value={activeProduct.supplierMerchant}
                  onChange={(e) =>
                    updateActive({ supplierMerchant: e.target.value })
                  }
                  className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <FieldLabel label="Purchase Channel" />
                <select
                  value={activeProduct.paymentMethod}
                  onChange={(e) =>
                    updateActive({
                      paymentMethod: e.target.value as PaymentMethodId,
                    })
                  }
                  className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
                >
                  {(
                    Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethodId[]
                  ).map((id) => (
                    <option key={id} value={id}>
                      {PAYMENT_METHOD_SHORT_LABELS[id]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <FieldLabel label="Price Basis" />
                <select
                  value={activeProduct.priceBasis}
                  onChange={(e) =>
                    updateActive({
                      priceBasis: e.target.value as 'USD' | 'BDT',
                    })
                  }
                  className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs font-medium text-[var(--text-primary)]"
                >
                  <option value="USD">USD Supplier Price</option>
                  <option value="BDT">Local BDT Price</option>
                </select>
              </div>

              <div>
                <FieldLabel
                  label={
                    activeProduct.priceBasis === 'USD'
                      ? 'Product Price (USD)'
                      : 'Product Price (BDT)'
                  }
                />
                {activeProduct.priceBasis === 'USD' ? (
                  <NumericInput
                    prefix="$"
                    value={activeProduct.priceUsd}
                    onChange={(v) => updateActive({ priceUsd: v })}
                  />
                ) : (
                  <NumericInput
                    prefix="৳"
                    value={activeProduct.priceBdt}
                    onChange={(v) => updateActive({ priceBdt: v })}
                  />
                )}
              </div>

              <div>
                <FieldLabel label="Cost Mode" />
                <select
                  value={activeProduct.costMode}
                  onChange={(e) =>
                    updateActive({
                      costMode: e.target.value as TransactionMode,
                    })
                  }
                  className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="actual">Actual Cost</option>
                  <option value="estimated">Estimated Cost</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <FieldLabel
                  label="Actual Cost Override (BDT)"
                  tooltip="Optional exact BDT base cost from your statement. Overrides USD rate conversion when cost mode is Actual."
                />
                <NumericInput
                  prefix="৳"
                  nullable
                  placeholder="Auto from channel"
                  value={activeProduct.actualTotalCostOverrideBdt}
                  onChange={() => {}}
                  onChangeNullable={(v) =>
                    updateActive({ actualTotalCostOverrideBdt: v })
                  }
                />
              </div>
              <div>
                <FieldLabel label="Supplier Charges (BDT)" />
                <NumericInput
                  prefix="৳"
                  value={activeProduct.supplierChargesBdt}
                  onChange={(v) => updateActive({ supplierChargesBdt: v })}
                />
              </div>
              <div>
                <FieldLabel label="Extra Payment Fees (BDT)" />
                <NumericInput
                  prefix="৳"
                  value={activeProduct.extraPaymentFeesBdt}
                  onChange={(v) => updateActive({ extraPaymentFeesBdt: v })}
                />
              </div>
              <div>
                <FieldLabel label="Supplier Tax (%)" />
                <NumericInput
                  suffix="%"
                  value={activeProduct.supplierTaxPct}
                  onChange={(v) => updateActive({ supplierTaxPct: v })}
                />
                <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={activeProduct.supplierTaxIncluded}
                    onChange={(e) =>
                      updateActive({ supplierTaxIncluded: e.target.checked })
                    }
                  />
                  Included in supplier price
                </label>
              </div>
            </div>

            {/* Selling Price Strategy & Customer VAT */}
            <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
              <div className="mb-2.5 text-xs font-semibold text-[var(--text-primary)]">
                Selling Price, Customer VAT & Rounding Rules
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <FieldLabel label="Target Profit Mode" />
                  <select
                    value={activeProduct.profitType}
                    onChange={(e) =>
                      updateActive({
                        profitType: e.target.value as ProfitType,
                      })
                    }
                    className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
                  >
                    <option value="fixed_bdt">Fixed BDT Profit</option>
                    <option value="percentage">Percentage Markup (%)</option>
                    <option value="custom_selling_price">
                      Custom Selling Price
                    </option>
                    <option value="minimum_profit_target">
                      Minimum Profit Target
                    </option>
                  </select>
                </div>

                {activeProduct.profitType === 'fixed_bdt' && (
                  <div>
                    <FieldLabel label="Fixed Profit (BDT)" />
                    <NumericInput
                      prefix="৳"
                      value={activeProduct.fixedProfitBdt}
                      onChange={(v) => updateActive({ fixedProfitBdt: v })}
                    />
                  </div>
                )}

                {activeProduct.profitType === 'percentage' && (
                  <div>
                    <FieldLabel
                      label="Target Profit (%)"
                      tooltip="Percentage markup added on top of total acquisition cost."
                    />
                    <NumericInput
                      suffix="%"
                      value={activeProduct.profitPct}
                      onChange={(v) => updateActive({ profitPct: v })}
                    />
                  </div>
                )}

                {activeProduct.profitType === 'custom_selling_price' && (
                  <div>
                    <FieldLabel label="Custom Selling Price" />
                    <NumericInput
                      prefix="৳"
                      value={activeProduct.customSellingPriceBdt}
                      onChange={(v) =>
                        updateActive({ customSellingPriceBdt: v })
                      }
                    />
                  </div>
                )}

                {activeProduct.profitType === 'minimum_profit_target' && (
                  <>
                    <div>
                      <FieldLabel label="Profit % Target" />
                      <NumericInput
                        suffix="%"
                        value={activeProduct.profitPct}
                        onChange={(v) => updateActive({ profitPct: v })}
                      />
                    </div>
                    <div>
                      <FieldLabel label="Minimum Profit Floor" />
                      <NumericInput
                        prefix="৳"
                        value={activeProduct.minimumProfitBdt}
                        onChange={(v) => updateActive({ minimumProfitBdt: v })}
                      />
                    </div>
                  </>
                )}

                <div>
                  <FieldLabel
                    label="Customer-Side VAT (%)"
                    tooltip="Configurable business selling VAT. Never assumed automatically; accounting treatment depends on your configuration."
                  />
                  <NumericInput
                    suffix="%"
                    value={activeProduct.customerVatPct}
                    onChange={(v) => updateActive({ customerVatPct: v })}
                  />
                  <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={activeProduct.vatIncludedInSellingPrice}
                      onChange={(e) =>
                        updateActive({
                          vatIncludedInSellingPrice: e.target.checked,
                        })
                      }
                    />
                    VAT included in price
                    <InfoTooltip text="VAT-inclusive extracts VAT via Price × VAT / (100 + VAT) instead of adding VAT on top. VAT-exclusive multiplies pre-VAT price by (1 + VAT rate)." />
                  </label>
                </div>

                <div>
                  <FieldLabel label="Price Rounding" />
                  <select
                    value={activeProduct.roundingRule}
                    onChange={(e) =>
                      updateActive({
                        roundingRule: e.target.value as PriceRoundingRule,
                      })
                    }
                    className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
                  >
                    <option value="none">Exact (2 decimals)</option>
                    <option value="nearest_1">Nearest ৳1</option>
                    <option value="nearest_5">Nearest ৳5</option>
                    <option value="nearest_10">Nearest ৳10</option>
                    <option value="nearest_50">Nearest ৳50</option>
                    <option value="custom">Custom Step</option>
                  </select>
                  {activeProduct.roundingRule === 'custom' && (
                    <div className="mt-1.5">
                      <NumericInput
                        prefix="৳"
                        min={1}
                        value={activeProduct.customRoundingStep}
                        onChange={(v) =>
                          updateActive({ customRoundingStep: v })
                        }
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>

            {pricing.warnings.length > 0 && (
              <div className="flex items-center gap-2 rounded-md border border-[var(--accent-red-border)] bg-[var(--accent-red-bg)] px-3 py-2 text-xs text-[var(--accent-red)]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{pricing.warnings[0]}</span>
              </div>
            )}

            {/* Pricing Output Summary */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {/* Cost & Selling Breakdown */}
              <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)] text-xs">
                <div className="flex justify-between bg-[var(--bg-canvas)] px-3 py-2 font-semibold text-[var(--text-secondary)]">
                  <span>Acquisition & Pricing Breakdown</span>
                  {pricing.effectiveUsdRateUsed !== null && (
                    <span className="tabular-nums">
                      @ {formatBdt(pricing.effectiveUsdRateUsed)}/USD
                    </span>
                  )}
                </div>
                <div className="flex justify-between px-3 py-2">
                  <span className="text-[var(--text-secondary)]">
                    Base Purchase Cost
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatBdt(pricing.basePurchaseCostBdt)}
                  </span>
                </div>
                <div className="flex justify-between px-3 py-2">
                  <span className="text-[var(--text-secondary)]">
                    Supplier + Extra Payment Fees
                  </span>
                  <span className="font-medium text-[var(--accent-red)] tabular-nums">
                    +
                    {formatBdt(
                      pricing.supplierChargesBdt + pricing.paymentFeesBdt
                    )}
                  </span>
                </div>
                <div className="flex justify-between px-3 py-2">
                  <span className="text-[var(--text-secondary)]">
                    Supplier Tax / VAT Added
                  </span>
                  <span className="font-medium text-[var(--accent-red)] tabular-nums">
                    +{formatBdt(pricing.supplierTaxBdt)}
                  </span>
                </div>
                <div className="flex justify-between bg-[var(--bg-canvas)] px-3 py-2 font-semibold">
                  <span>Total Acquisition Cost</span>
                  <span className="tabular-nums">
                    {formatBdt(pricing.totalAcquisitionCostBdt)}
                  </span>
                </div>
                <div className="flex justify-between px-3 py-2">
                  <span className="text-[var(--text-secondary)]">
                    Selling Price Before VAT
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatBdt(pricing.sellingPriceBeforeVatBdt)}
                  </span>
                </div>
                <div className="flex justify-between px-3 py-2">
                  <span className="text-[var(--text-secondary)]">
                    Customer Selling VAT (
                    {activeProduct.vatIncludedInSellingPrice
                      ? 'Included portion'
                      : 'Added'}
                    )
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatBdt(pricing.finalSellingVatBdt)}
                  </span>
                </div>
              </div>

              {/* Final Recommended Customer Price + Margin vs Markup */}
              <div className="flex flex-col justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Recommended Customer Price
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <div className="text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                      {formatBdt(pricing.roundedSellingPriceBdt)}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] tabular-nums">
                      Unrounded: {formatBdt(pricing.recommendedSellingPriceBdt)}
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[var(--border-hairline)] pt-3 text-xs">
                  <div className="rounded border border-[var(--border-hairline)] bg-white p-2.5">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Gross Profit
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatBdt(pricing.grossProfitBdt)}
                    </div>
                  </div>
                  <div className="rounded border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-bg)] p-2.5">
                    <div className="text-[11px] text-[var(--accent-emerald)]">
                      Net Profit (Ex-VAT)
                    </div>
                    <div
                      className={`mt-0.5 text-sm font-semibold tabular-nums ${
                        pricing.netProfitBdt >= 0
                          ? 'text-[var(--accent-emerald)]'
                          : 'text-[var(--accent-red)]'
                      }`}
                    >
                      {formatBdt(pricing.netProfitBdt)}
                    </div>
                  </div>
                  <div className="rounded border border-[var(--border-hairline)] bg-white p-2.5">
                    <div className="flex items-center text-[11px] text-[var(--text-muted)]">
                      Profit Margin
                      <InfoTooltip text="Net Profit ÷ Net Selling Revenue (ex-VAT). Measures share of selling price kept as profit." />
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatPct(pricing.profitMarginPct)}
                    </div>
                  </div>
                  <div className="rounded border border-[var(--border-hairline)] bg-white p-2.5">
                    <div className="flex items-center text-[11px] text-[var(--text-muted)]">
                      Cost Markup
                      <InfoTooltip text="Net Profit ÷ Total Acquisition Cost. Measures percentage added on top of your cost." />
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatPct(pricing.markupPct)}
                    </div>
                  </div>
                </div>

                <p className="mt-2.5 text-[10px] leading-relaxed text-[var(--text-muted)]">
                  Configurable accounting assumptions only—verify applicable statutory VAT obligations with your tax advisor.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center rounded-md border border-dashed border-[var(--border-hairline)] p-8 text-xs text-[var(--text-muted)] lg:col-span-8">
            Add a product to calculate selling prices and margins.
          </div>
        )}
      </div>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete product?"
        description={`Remove "${deleteTarget?.name ?? ''}" from your priced product catalog?`}
        confirmLabel="Delete Product"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteProduct(deleteTarget.id);
            if (selectedId === deleteTarget.id) setSelectedId('');
          }
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}
