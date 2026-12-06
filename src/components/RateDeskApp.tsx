'use client';

import {
  Check,
  Download,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { AnalyticsCharts } from './AnalyticsCharts';
import { ComparisonSection } from './ComparisonSection';
import { GlobalSettingsDrawer } from './GlobalSettingsDrawer';
import { PaymentProfilesSection } from './PaymentProfilesSection';
import { ProductPricingSection } from './ProductPricingSection';
import { SummaryMetrics } from './SummaryMetrics';
import { TransactionHistorySection } from './TransactionHistorySection';
import { ConfirmModal } from './ui/ConfirmModal';
import { UniversalCalculatorSection } from './UniversalCalculatorSection';
import { useRateDeskStore } from '@/hooks/useRateDeskStore';
import {
  calculateUniversalCost,
  computeDashboardSummary,
} from '@/lib/calculations';
import { isValidPersistedState, triggerFileDownload } from '@/lib/export';

type WorkspaceView =
  | 'all'
  | 'calculator'
  | 'comparison'
  | 'pricing'
  | 'profiles'
  | 'history';

const VIEW_TABS: { id: WorkspaceView; label: string }[] = [
  { id: 'all', label: 'Full Desk' },
  { id: 'calculator', label: 'USD Calculator' },
  { id: 'comparison', label: 'Compare Channels' },
  { id: 'pricing', label: 'Product Pricing' },
  { id: 'profiles', label: 'Payment Profiles' },
  { id: 'history', label: 'History & Charts' },
];

export function RateDeskApp() {
  const {
    state,
    hydrated,
    updateSettings,
    syncSettingsToCalculator,
    updateCalculator,
    resetCalculator,
    applyProfileToCalculator,
    upsertProfile,
    deleteProfile,
    setDefaultProfile,
    upsertProduct,
    deleteProduct,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    restoreState,
    resetAllToDefaults,
  } = useRateDeskStore();

  const [activeView, setActiveView] = useState<WorkspaceView>('all');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  const activeResult = useMemo(
    () => calculateUniversalCost(state.calculator),
    [state.calculator]
  );

  const summary = useMemo(
    () =>
      computeDashboardSummary(
        state.transactions,
        state.products,
        state.calculator,
        state.settings
      ),
    [state.transactions, state.products, state.calculator, state.settings]
  );

  const handleExportJsonBackup = () => {
    triggerFileDownload(
      JSON.stringify(state, null, 2),
      `dollarkothaykoto-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    setBackupFeedback('Backup downloaded');
    setTimeout(() => setBackupFeedback(null), 2000);
  };

  const handleImportJsonBackup = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result));
        if (isValidPersistedState(parsed)) {
          restoreState(parsed);
          setBackupFeedback('Backup restored');
        } else {
          setBackupFeedback('Invalid backup format');
        }
      } catch {
        setBackupFeedback('Failed to parse JSON');
      } finally {
        setTimeout(() => setBackupFeedback(null), 2500);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const showSection = (section: Exclude<WorkspaceView, 'all'>) =>
    activeView === 'all' || activeView === section;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[var(--text-primary)] text-xs font-bold tracking-tight text-white">
              DK
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  DollarKothayKoto
                </h1>
                <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                  User-Entered Rates
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                USD acquisition cost, fee engine & BDT digital product pricing
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {backupFeedback && (
              <span className="inline-flex items-center gap-1 rounded border border-[var(--accent-emerald-border)] bg-[var(--accent-emerald-bg)] px-2 py-1 text-[11px] font-medium text-[var(--accent-emerald)]">
                <Check className="h-3 w-3" />
                {backupFeedback}
              </span>
            )}

            <button
              type="button"
              onClick={handleExportJsonBackup}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Backup JSON</span>
            </button>

            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-white px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Restore</span>
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportJsonBackup}
              className="hidden"
              aria-label="Restore JSON backup file"
            />

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--text-primary)] px-3 text-xs font-medium text-white hover:opacity-90"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Global Settings
            </button>
          </div>
        </div>

        {/* Single-Page Segmented Navigation */}
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          <div className="mx-auto flex max-w-[1400px] items-center gap-1 overflow-x-auto px-4 py-1.5 sm:px-6">
            {VIEW_TABS.map((tab) => {
              const active = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveView(tab.id)}
                  className={`shrink-0 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-white text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-hairline)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
            {!hydrated && (
              <span className="ml-auto text-[11px] text-[var(--text-muted)]">
                Loading saved state…
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1400px] space-y-5 px-4 py-5 sm:px-6">
        <SummaryMetrics activeResult={activeResult} summary={summary} />

        {showSection('calculator') && (
          <UniversalCalculatorSection
            calculator={state.calculator}
            result={activeResult}
            settings={state.settings}
            profiles={state.profiles}
            onChange={updateCalculator}
            onReset={resetCalculator}
            onApplyProfile={applyProfileToCalculator}
            onSaveTransaction={addTransaction}
          />
        )}

        {showSection('comparison') && (
          <ComparisonSection calculator={state.calculator} />
        )}

        {showSection('pricing') && (
          <ProductPricingSection
            products={state.products}
            calculator={state.calculator}
            settings={state.settings}
            onUpsertProduct={upsertProduct}
            onDeleteProduct={deleteProduct}
          />
        )}

        {showSection('profiles') && (
          <PaymentProfilesSection
            profiles={state.profiles}
            onApplyProfile={applyProfileToCalculator}
            onUpsertProfile={upsertProfile}
            onDeleteProfile={deleteProfile}
            onSetDefault={setDefaultProfile}
          />
        )}

        {showSection('history') && (
          <>
            <AnalyticsCharts activeResult={activeResult} summary={summary} />
            <TransactionHistorySection
              transactions={state.transactions}
              onUpdateTransaction={updateTransaction}
              onAddTransaction={addTransaction}
              onDeleteTransaction={deleteTransaction}
            />
          </>
        )}
      </main>

      <footer className="border-t border-[var(--border-hairline)] bg-white py-4 text-center text-[11px] text-[var(--text-muted)]">
        DollarKothayKoto · Local-first browser persistence · All rates & VAT treatments are user-configured accounting assumptions.
      </footer>

      <GlobalSettingsDrawer
        open={settingsOpen}
        settings={state.settings}
        onClose={() => setSettingsOpen(false)}
        onChange={(next) => updateSettings(() => next)}
        onApplyToCalculator={(next) => {
          syncSettingsToCalculator(next);
          setSettingsOpen(false);
        }}
        onResetAll={() => {
          setSettingsOpen(false);
          setResetConfirmOpen(true);
        }}
      />

      <ConfirmModal
        open={resetConfirmOpen}
        title="Reset all DollarKothayKoto data?"
        description="This will restore default settings, example profiles, product catalog, and the example transaction, removing your custom saved records."
        confirmLabel="Reset Everything"
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          resetAllToDefaults();
          setResetConfirmOpen(false);
        }}
      />
    </div>
  );
}
