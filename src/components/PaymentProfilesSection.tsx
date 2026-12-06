'use client';

import { Check, Copy, Edit3, Plus, Star, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { ConfirmModal } from './ui/ConfirmModal';
import { FieldLabel, NumericInput } from './ui/FormControls';
import { PAYMENT_METHOD_LABELS, PAYMENT_METHOD_SHORT_LABELS } from '@/lib/defaults';
import { formatBdt, formatPct } from '@/lib/format';
import type { PaymentMethodId, PaymentProfile, TaxInclusion } from '@/lib/types';

interface PaymentProfilesSectionProps {
  profiles: PaymentProfile[];
  onApplyProfile: (profile: PaymentProfile) => void;
  onUpsertProfile: (profile: PaymentProfile) => void;
  onDeleteProfile: (id: string) => void;
  onSetDefault: (id: string) => void;
}

const TAX_TREATMENTS: { value: TaxInclusion; label: string }[] = [
  { value: 'not_applicable', label: 'Not applicable' },
  { value: 'included_in_displayed_price', label: 'Included in price' },
  { value: 'added_at_checkout', label: 'Added at checkout' },
  { value: 'added_by_bank', label: 'Added by bank' },
  { value: 'added_by_payment_provider', label: 'Added by provider' },
  { value: 'unknown_needs_verification', label: 'Unknown / unverified' },
];

function createEmptyProfile(): PaymentProfile {
  return {
    id: `profile-${Date.now()}`,
    name: 'New Payment Profile',
    paymentMethod: 'redotpay',
    isDefault: false,
    description: '',
    usdtBuyRateBdt: 128,
    redotPayConversionFeePct: 1,
    bkashCashOutPct: 1.85,
    bkashCashOutFixedBdt: 0,
    bkashSendMoneyFeeBdt: 10,
    applySendMoneyFee: false,
    bankAppliedExchangeRateBdt: 124.5,
    fxMarkupPct: 3,
    vatOnMarkupPct: 15,
    vatOnMarkupEnabled: false,
    transactionTaxPct: 0,
    transactionTaxTreatment: 'unknown_needs_verification',
    cardFeePct: 0,
    cardFeeFixedBdt: 0,
    bankProcessingChargeBdt: 0,
    otherFixedChargesBdt: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function PaymentProfilesSection({
  profiles,
  onApplyProfile,
  onUpsertProfile,
  onDeleteProfile,
  onSetDefault,
}: PaymentProfilesSectionProps) {
  const [editing, setEditing] = useState<PaymentProfile | null>(null);
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PaymentProfile | null>(null);

  const handleLoad = (profile: PaymentProfile) => {
    onApplyProfile(profile);
    setAppliedId(profile.id);
    setTimeout(() => setAppliedId(null), 1500);
  };

  const handleDuplicate = (profile: PaymentProfile) => {
    onUpsertProfile({
      ...profile,
      id: `profile-${Date.now()}`,
      name: `${profile.name} (Copy)`,
      isDefault: false,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSaveEdit = () => {
    if (!editing) return;
    onUpsertProfile({
      ...editing,
      name: editing.name.trim() || 'Untitled Profile',
      updatedAt: new Date().toISOString(),
    });
    setEditing(null);
  };

  return (
    <section
      id="profiles"
      className="rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Saved Payment Profiles
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Reusable channel presets (e.g., RedotPay + bKash, CityMaxx Amex). Editing a profile never mutates historical transactions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing(createEmptyProfile())}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--text-primary)] px-3 text-xs font-medium text-white hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          New Profile
        </button>
      </div>

      {/* Inline Editor */}
      {editing && (
        <div className="mt-4 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Configure Payment Profile
            </h3>
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={editing.isDefault}
                onChange={(e) =>
                  setEditing({ ...editing, isDefault: e.target.checked })
                }
              />
              Set as default
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <FieldLabel label="Profile Name" />
              <input
                type="text"
                value={editing.name}
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
                className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-primary)]"
              />
            </div>
            <div>
              <FieldLabel label="Payment Method" />
              <select
                value={editing.paymentMethod}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    paymentMethod: e.target.value as PaymentMethodId,
                  })
                }
                className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs text-[var(--text-primary)]"
              >
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethodId[]).map(
                  (id) => (
                    <option key={id} value={id}>
                      {PAYMENT_METHOD_LABELS[id]}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <FieldLabel label="Description" />
              <input
                type="text"
                value={editing.description}
                onChange={(e) =>
                  setEditing({ ...editing, description: e.target.value })
                }
                placeholder="Notes on fees/limits"
                className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          {editing.paymentMethod === 'redotpay' && (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <FieldLabel label="USDT Buy Rate (BDT)" />
                <NumericInput
                  prefix="৳"
                  value={editing.usdtBuyRateBdt}
                  onChange={(v) =>
                    setEditing({ ...editing, usdtBuyRateBdt: v })
                  }
                />
              </div>
              <div>
                <FieldLabel label="Conversion Fee (%)" />
                <NumericInput
                  suffix="%"
                  value={editing.redotPayConversionFeePct}
                  onChange={(v) =>
                    setEditing({ ...editing, redotPayConversionFeePct: v })
                  }
                />
              </div>
              <div>
                <FieldLabel label="bKash Cash-Out (%)" />
                <NumericInput
                  suffix="%"
                  value={editing.bkashCashOutPct}
                  onChange={(v) =>
                    setEditing({ ...editing, bkashCashOutPct: v })
                  }
                />
              </div>
              <div>
                <FieldLabel label="Send Money Fee (BDT)" />
                <NumericInput
                  prefix="৳"
                  value={editing.bkashSendMoneyFeeBdt}
                  onChange={(v) =>
                    setEditing({ ...editing, bkashSendMoneyFeeBdt: v })
                  }
                />
              </div>
            </div>
          )}

          {editing.paymentMethod === 'bank_card_usd' && (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div>
                <FieldLabel label="Bank USD Rate" />
                <NumericInput
                  prefix="৳"
                  value={editing.bankAppliedExchangeRateBdt}
                  onChange={(v) =>
                    setEditing({
                      ...editing,
                      bankAppliedExchangeRateBdt: v,
                    })
                  }
                />
              </div>
              <div>
                <FieldLabel label="FX Markup (%)" />
                <NumericInput
                  suffix="%"
                  value={editing.fxMarkupPct}
                  onChange={(v) => setEditing({ ...editing, fxMarkupPct: v })}
                />
              </div>
              <div>
                <FieldLabel label="VAT on Markup (%)" />
                <NumericInput
                  suffix="%"
                  value={editing.vatOnMarkupPct}
                  onChange={(v) =>
                    setEditing({ ...editing, vatOnMarkupPct: v })
                  }
                />
                <label className="mt-1 inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={editing.vatOnMarkupEnabled}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        vatOnMarkupEnabled: e.target.checked,
                      })
                    }
                  />
                  Enabled
                </label>
              </div>
              <div>
                <FieldLabel label="Tx Tax (%)" />
                <NumericInput
                  suffix="%"
                  value={editing.transactionTaxPct}
                  onChange={(v) =>
                    setEditing({ ...editing, transactionTaxPct: v })
                  }
                />
              </div>
              <div>
                <FieldLabel label="Tax Treatment" />
                <select
                  value={editing.transactionTaxTreatment}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      transactionTaxTreatment: e.target.value as TaxInclusion,
                    })
                  }
                  className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs"
                >
                  {TAX_TREATMENTS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {(editing.paymentMethod === 'bank_card_bdt' ||
            editing.paymentMethod === 'google_play_bdt' ||
            editing.paymentMethod === 'apple_app_store_bdt' ||
            editing.paymentMethod === 'custom') && (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <FieldLabel label="Bank Processing (BDT)" />
                <NumericInput
                  prefix="৳"
                  value={editing.bankProcessingChargeBdt}
                  onChange={(v) =>
                    setEditing({ ...editing, bankProcessingChargeBdt: v })
                  }
                />
              </div>
              <div>
                <FieldLabel label="Card Fee (%)" />
                <NumericInput
                  suffix="%"
                  value={editing.cardFeePct}
                  onChange={(v) => setEditing({ ...editing, cardFeePct: v })}
                />
              </div>
              <div>
                <FieldLabel label="Card Fixed Fee (BDT)" />
                <NumericInput
                  prefix="৳"
                  value={editing.cardFeeFixedBdt}
                  onChange={(v) =>
                    setEditing({ ...editing, cardFeeFixedBdt: v })
                  }
                />
              </div>
              <div>
                <FieldLabel label="Other Fixed Charges" />
                <NumericInput
                  prefix="৳"
                  value={editing.otherFixedChargesBdt}
                  onChange={(v) =>
                    setEditing({ ...editing, otherFixedChargesBdt: v })
                  }
                />
              </div>
            </div>
          )}

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-md border border-[var(--border-hairline)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveEdit}
              className="rounded-md bg-[var(--text-primary)] px-3.5 py-1.5 text-xs font-medium text-white"
            >
              Save Profile
            </button>
          </div>
        </div>
      )}

      {/* Profile Cards */}
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {profiles.map((profile) => (
          <div
            key={profile.id}
            className="flex flex-col justify-between rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                      {profile.name}
                    </h3>
                    {profile.isDefault && (
                      <span className="rounded bg-[var(--accent-emerald-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-emerald)]">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                    {PAYMENT_METHOD_SHORT_LABELS[profile.paymentMethod]}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onSetDefault(profile.id)}
                  title="Set as default profile"
                  aria-label={`Set ${profile.name} as default`}
                  className={`rounded p-1 transition-colors ${
                    profile.isDefault
                      ? 'text-[var(--accent-amber)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Star
                    className="h-3.5 w-3.5"
                    fill={profile.isDefault ? 'currentColor' : 'none'}
                  />
                </button>
              </div>

              {profile.description && (
                <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {profile.description}
                </p>
              )}

              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] tabular-nums text-[var(--text-primary)]">
                {profile.paymentMethod === 'redotpay' && (
                  <>
                    <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[var(--border-hairline)]">
                      USDT {formatBdt(profile.usdtBuyRateBdt)}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[var(--border-hairline)]">
                      Fee {formatPct(profile.redotPayConversionFeePct)}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[var(--border-hairline)]">
                      Cash-out {formatPct(profile.bkashCashOutPct)}
                    </span>
                  </>
                )}
                {profile.paymentMethod === 'bank_card_usd' && (
                  <>
                    <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[var(--border-hairline)]">
                      Rate {formatBdt(profile.bankAppliedExchangeRateBdt)}
                    </span>
                    <span className="rounded bg-white px-2 py-0.5 ring-1 ring-[var(--border-hairline)]">
                      FX {formatPct(profile.fxMarkupPct)}
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5">
              <button
                type="button"
                onClick={() => handleLoad(profile)}
                className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-white px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                {appliedId === profile.id ? (
                  <>
                    <Check className="h-3 w-3 text-[var(--accent-emerald)]" />
                    Applied
                  </>
                ) : (
                  <>
                    <Upload className="h-3 w-3" />
                    Load
                  </>
                )}
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setEditing(profile)}
                  aria-label={`Edit ${profile.name}`}
                  className="rounded p-1.5 text-[var(--text-muted)] hover:bg-white hover:text-[var(--text-primary)]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(profile)}
                  aria-label={`Duplicate ${profile.name}`}
                  className="rounded p-1.5 text-[var(--text-muted)] hover:bg-white hover:text-[var(--text-primary)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(profile)}
                  aria-label={`Delete ${profile.name}`}
                  className="rounded p-1.5 text-[var(--text-muted)] hover:bg-white hover:text-[var(--accent-red)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete payment profile?"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ''}"? Historical transactions using this profile will remain intact.`}
        confirmLabel="Delete Profile"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteProfile(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}
