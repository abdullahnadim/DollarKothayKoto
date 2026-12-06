'use client';

import {
  ArrowUpDown,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmModal } from './ui/ConfirmModal';
import { FieldLabel, NumericInput } from './ui/FormControls';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHOD_SHORT_LABELS,
} from '@/lib/defaults';
import {
  buildTransactionsCsv,
  buildTransactionsExcelXml,
  triggerFileDownload,
} from '@/lib/export';
import { formatBdt, formatUsd } from '@/lib/format';
import type { PaymentMethodId, TransactionRecord } from '@/lib/types';

interface TransactionHistorySectionProps {
  transactions: TransactionRecord[];
  onUpdateTransaction: (tx: TransactionRecord) => void;
  onAddTransaction: (tx: TransactionRecord) => void;
  onDeleteTransaction: (id: string) => void;
}

type SortKey = 'date' | 'totalCostBdt' | 'usdAmount' | 'effectiveUsdRate';

export function TransactionHistorySection({
  transactions,
  onUpdateTransaction,
  onAddTransaction,
  onDeleteTransaction,
}: TransactionHistorySectionProps) {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethodId>(
    'all'
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortAsc, setSortAsc] = useState(false);

  const [detailTx, setDetailTx] = useState<TransactionRecord | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TransactionRecord | null>(
    null
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (methodFilter !== 'all' && tx.paymentMethod !== methodFilter) {
          return false;
        }
        if (dateFrom && tx.date < dateFrom) return false;
        if (dateTo && tx.date > dateTo) return false;
        if (!q) return true;
        return (
          tx.merchant.toLowerCase().includes(q) ||
          tx.product.toLowerCase().includes(q) ||
          tx.notes.toLowerCase().includes(q) ||
          PAYMENT_METHOD_SHORT_LABELS[tx.paymentMethod]
            .toLowerCase()
            .includes(q)
        );
      })
      .sort((a, b) => {
        let diff = 0;
        if (sortKey === 'date') {
          diff = a.date.localeCompare(b.date);
        } else {
          const av = a[sortKey] ?? 0;
          const bv = b[sortKey] ?? 0;
          diff = av - bv;
        }
        return sortAsc ? diff : -diff;
      });
  }, [transactions, search, methodFilter, dateFrom, dateTo, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((v) => !v);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const handleExportCsv = () => {
    const csv = buildTransactionsCsv(filtered);
    triggerFileDownload(
      csv,
      `dollarkothaykoto-transactions-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  const handleExportExcel = () => {
    const xml = buildTransactionsExcelXml(filtered);
    triggerFileDownload(
      xml,
      `dollarkothaykoto-transactions-${new Date().toISOString().slice(0, 10)}.xls`,
      'application/vnd.ms-excel'
    );
  };

  const handleDuplicate = (tx: TransactionRecord) => {
    onAddTransaction({
      ...tx,
      id: `tx-${Date.now()}`,
      merchant: `${tx.merchant} (Copy)`,
      isExample: false,
      createdAt: new Date().toISOString(),
    });
  };

  const handleSaveEdit = () => {
    if (!editingTx) return;
    const nextEffective =
      editingTx.usdAmount && editingTx.usdAmount > 0
        ? Number((editingTx.totalCostBdt / editingTx.usdAmount).toFixed(2))
        : null;
    onUpdateTransaction({
      ...editingTx,
      effectiveUsdRate: nextEffective,
      isExample: false,
    });
    setEditingTx(null);
  };

  return (
    <section
      id="history"
      className="rounded-lg border border-[var(--border-hairline)] bg-white p-4 shadow-[0_1px_2px_rgba(20,20,18,0.03)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Saved Calculations & Transaction History
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Search, audit breakdowns, edit, duplicate, or export transaction logs as CSV or Excel.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filtered.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-45"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex h-9 items-center gap-2 rounded-md border border-[var(--border-hairline)] bg-white px-2.5">
          <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search merchant, product, notes…"
            className="w-full bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by payment method"
          value={methodFilter}
          onChange={(e) =>
            setMethodFilter(e.target.value as 'all' | PaymentMethodId)
          }
          className="h-9 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="all">All Payment Methods</option>
          {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethodId[]).map(
            (id) => (
              <option key={id} value={id}>
                {PAYMENT_METHOD_SHORT_LABELS[id]}
              </option>
            )
          )}
        </select>

        <input
          type="date"
          aria-label="Filter start date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="h-9 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
        />
        <input
          type="date"
          aria-label="Filter end date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="h-9 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs text-[var(--text-primary)]"
        />
      </div>

      {/* Edit Modal / Inline Box */}
      {editingTx && (
        <div className="mt-3 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Edit Transaction Record
            </span>
            <button
              type="button"
              onClick={() => setEditingTx(null)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <FieldLabel label="Date" />
              <input
                type="date"
                value={editingTx.date}
                onChange={(e) =>
                  setEditingTx({ ...editingTx, date: e.target.value })
                }
                className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs"
              />
            </div>
            <div>
              <FieldLabel label="Merchant" />
              <input
                type="text"
                value={editingTx.merchant}
                onChange={(e) =>
                  setEditingTx({ ...editingTx, merchant: e.target.value })
                }
                className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs"
              />
            </div>
            <div>
              <FieldLabel label="Product" />
              <input
                type="text"
                value={editingTx.product}
                onChange={(e) =>
                  setEditingTx({ ...editingTx, product: e.target.value })
                }
                className="h-9 w-full rounded-md border border-[var(--border-hairline)] bg-white px-2 text-xs"
              />
            </div>
            <div>
              <FieldLabel label="USD Amount" />
              <NumericInput
                prefix="$"
                nullable
                value={editingTx.usdAmount}
                onChange={() => {}}
                onChangeNullable={(v) =>
                  setEditingTx({ ...editingTx, usdAmount: v })
                }
              />
            </div>
            <div>
              <FieldLabel label="Total Cost (BDT)" />
              <NumericInput
                prefix="৳"
                value={editingTx.totalCostBdt}
                onChange={(v) =>
                  setEditingTx({ ...editingTx, totalCostBdt: v })
                }
              />
            </div>
            <div>
              <FieldLabel label="Tax (BDT)" />
              <NumericInput
                prefix="৳"
                value={editingTx.taxBdt}
                onChange={(v) => setEditingTx({ ...editingTx, taxBdt: v })}
              />
            </div>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <input
              type="text"
              value={editingTx.notes}
              onChange={(e) =>
                setEditingTx({ ...editingTx, notes: e.target.value })
              }
              placeholder="Notes"
              className="h-8 flex-1 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs"
            />
            <button
              type="button"
              onClick={handleSaveEdit}
              className="h-8 rounded-md bg-[var(--text-primary)] px-3 text-xs font-medium text-white"
            >
              Update Transaction
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="mt-3 overflow-x-auto rounded-md border border-[var(--border-hairline)]">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead className="bg-[var(--bg-canvas)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            <tr className="border-b border-[var(--border-hairline)]">
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleSort('date')}
                  className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                >
                  Date
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5">Merchant & Product</th>
              <th className="px-3 py-2.5">Channel</th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('usdAmount')}
                  className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                >
                  USD
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 text-right">Base BDT</th>
              <th className="px-3 py-2.5 text-right">Tax & Fees</th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('totalCostBdt')}
                  className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                >
                  Total Cost
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('effectiveUsdRate')}
                  className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                >
                  Eff. Rate
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {filtered.map((tx) => (
              <tr key={tx.id} className="bg-white hover:bg-[var(--bg-canvas)]">
                <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-[var(--text-secondary)]">
                  {tx.date}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                    <span>{tx.merchant}</span>
                    {tx.isExample && (
                      <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                        Example
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {tx.product}
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <div className="text-[var(--text-primary)]">
                    {PAYMENT_METHOD_SHORT_LABELS[tx.paymentMethod]}
                  </div>
                  <div className="text-[10px] uppercase text-[var(--text-muted)]">
                    {tx.mode}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text-primary)]">
                  {formatUsd(tx.usdAmount)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text-secondary)]">
                  {formatBdt(tx.bdtBaseAmount)}
                </td>
                <td className="px-3 py-2.5 text-right tabular-nums text-[var(--accent-red)]">
                  {formatBdt(tx.taxBdt + tx.otherChargesBdt)}
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[var(--text-primary)]">
                  {formatBdt(tx.totalCostBdt)}
                </td>
                <td className="px-3 py-2.5 text-right font-medium tabular-nums text-[var(--accent-emerald)]">
                  {tx.effectiveUsdRate !== null
                    ? formatBdt(tx.effectiveUsdRate)
                    : '—'}
                </td>
                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setDetailTx(tx)}
                      title="View full breakdown"
                      aria-label={`Inspect ${tx.merchant}`}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTx(tx)}
                      title="Edit transaction"
                      aria-label={`Edit ${tx.merchant}`}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(tx)}
                      title="Duplicate transaction"
                      aria-label={`Duplicate ${tx.merchant}`}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(tx)}
                      title="Delete transaction"
                      aria-label={`Delete ${tx.merchant}`}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-red)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {filtered.length === 0 && (
              <tr>
                <td
                  colSpan={9}
                  className="px-3 py-6 text-center text-xs text-[var(--text-muted)]"
                >
                  No transactions match your current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Transaction Detail Drawer */}
      {detailTx && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30">
          <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--border-hairline)] bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {detailTx.merchant}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {detailTx.product} · {detailTx.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTx(null)}
                aria-label="Close transaction drawer"
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                <div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Total Acquisition Cost
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-[var(--text-primary)] tabular-nums">
                    {formatBdt(detailTx.totalCostBdt)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Effective USD Rate
                  </div>
                  <div className="mt-0.5 text-lg font-bold text-[var(--accent-emerald)] tabular-nums">
                    {detailTx.effectiveUsdRate !== null
                      ? formatBdt(detailTx.effectiveUsdRate)
                      : '—'}
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-md border border-[var(--border-hairline)] p-3">
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">
                    Payment Method
                  </span>
                  <span className="font-medium">
                    {PAYMENT_METHOD_LABELS[detailTx.paymentMethod]}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">
                    Transaction Mode
                  </span>
                  <span className="font-medium uppercase">{detailTx.mode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">
                    Merchant USD
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatUsd(detailTx.usdAmount)}
                  </span>
                </div>
                {detailTx.usdtDeducted !== null &&
                  detailTx.usdtDeducted !== undefined && (
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">
                        USDT Deducted
                      </span>
                      <span className="font-medium tabular-nums">
                        {detailTx.usdtDeducted.toFixed(4)} USDT
                      </span>
                    </div>
                  )}
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">
                    Base BDT Cost
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatBdt(detailTx.bdtBaseAmount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Tax Paid</span>
                  <span className="font-medium text-[var(--accent-red)] tabular-nums">
                    {formatBdt(detailTx.taxBdt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">
                    Other Fees & Charges
                  </span>
                  <span className="font-medium text-[var(--accent-red)] tabular-nums">
                    {formatBdt(detailTx.otherChargesBdt)}
                  </span>
                </div>
              </div>

              {detailTx.breakdownSnapshot &&
                detailTx.breakdownSnapshot.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Saved Breakdown Snapshot
                    </h4>
                    <div className="divide-y divide-[var(--border-hairline)] rounded-md border border-[var(--border-hairline)]">
                      {detailTx.breakdownSnapshot.map((line) => (
                        <div
                          key={line.id}
                          className="flex items-start justify-between gap-2 px-3 py-2"
                        >
                          <div>
                            <div className="font-medium text-[var(--text-primary)]">
                              {line.label}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {line.formulaNote}
                            </div>
                          </div>
                          <div className="shrink-0 font-semibold tabular-nums">
                            {formatBdt(line.amountBdt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {detailTx.notes && (
                <div className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  <div className="mb-1 font-semibold text-[var(--text-primary)]">
                    Notes
                  </div>
                  {detailTx.notes}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete transaction?"
        description={`Delete "${deleteTarget?.merchant ?? ''}" (${formatBdt(deleteTarget?.totalCostBdt)}) from transaction history?`}
        confirmLabel="Delete Transaction"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteTransaction(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}
