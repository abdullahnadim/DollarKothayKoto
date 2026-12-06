'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_CALCULATOR_INPUT,
  DEFAULT_SETTINGS,
  INITIAL_PERSISTED_STATE,
} from '@/lib/defaults';
import { isValidPersistedState } from '@/lib/export';
import type {
  DollarKothayKotoState,
  GlobalSettings,
  PaymentProfile,
  ProductRecord,
  TransactionRecord,
  UniversalCalculatorInput,
} from '@/lib/types';

const STORAGE_KEY = 'dollarkothaykoto_state_v1';
const LEGACY_STORAGE_KEY = 'ratedesk_state_v1';

export function useRateDeskStore() {
  const [state, setState] = useState<DollarKothayKotoState>(INITIAL_PERSISTED_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw =
        window.localStorage.getItem(STORAGE_KEY) ??
        window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidPersistedState(parsed)) {
          setState({
            ...INITIAL_PERSISTED_STATE,
            ...parsed,
            calculator: {
              ...DEFAULT_CALCULATOR_INPUT,
              ...parsed.calculator,
              redotpay: {
                ...DEFAULT_CALCULATOR_INPUT.redotpay,
                ...parsed.calculator.redotpay,
              },
            },
          });
        }
      }
    } catch {
      // Fall back cleanly to initial state if storage is corrupt or unavailable
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors cleanly
    }
  }, [state, hydrated]);

  const updateSettings = useCallback(
    (updater: (prev: GlobalSettings) => GlobalSettings) => {
      setState((prev) => ({
        ...prev,
        settings: updater(prev.settings),
      }));
    },
    []
  );

  const syncSettingsToCalculator = useCallback((nextSettings: GlobalSettings) => {
    setState((prev) => ({
      ...prev,
      settings: nextSettings,
      calculator: {
        ...prev.calculator,
        redotpay: {
          ...prev.calculator.redotpay,
          usdtBuyRateBdt: nextSettings.usdtBuyRateBdt,
          redotPayConversionFeePct: nextSettings.redotPayConversionFeePct,
          bkashCashOutPct: nextSettings.bkashCashOutPct,
          bkashSendMoneyFeeBdt: nextSettings.bkashSendMoneyFeeBdt,
        },
        bankCardUsd: {
          ...prev.calculator.bankCardUsd,
          bankAppliedExchangeRateBdt: nextSettings.usdBuyRateBdt,
          cardProcessingFeePct: nextSettings.defaultCardTxFeePct,
        },
        bankCardBdt: {
          ...prev.calculator.bankCardBdt,
          bankProcessingChargeBdt: nextSettings.defaultBankTxFeeBdt,
          cardTransactionFeePct: nextSettings.defaultCardTxFeePct,
        },
      },
    }));
  }, []);

  const updateCalculator = useCallback(
    (updater: (prev: UniversalCalculatorInput) => UniversalCalculatorInput) => {
      setState((prev) => ({
        ...prev,
        calculator: updater(prev.calculator),
      }));
    },
    []
  );

  const resetCalculator = useCallback(() => {
    setState((prev) => ({
      ...prev,
      calculator: {
        ...DEFAULT_CALCULATOR_INPUT,
        redotpay: {
          ...DEFAULT_CALCULATOR_INPUT.redotpay,
          usdtBuyRateBdt: prev.settings.usdtBuyRateBdt,
          redotPayConversionFeePct: prev.settings.redotPayConversionFeePct,
          bkashCashOutPct: prev.settings.bkashCashOutPct,
          bkashSendMoneyFeeBdt: prev.settings.bkashSendMoneyFeeBdt,
        },
      },
    }));
  }, []);

  const applyProfileToCalculator = useCallback((profile: PaymentProfile) => {
    setState((prev) => {
      const calc = prev.calculator;
      if (profile.paymentMethod === 'redotpay') {
        return {
          ...prev,
          calculator: {
            ...calc,
            paymentMethod: 'redotpay',
            redotpay: {
              ...calc.redotpay,
              usdtBuyRateBdt: profile.usdtBuyRateBdt,
              redotPayConversionFeePct: profile.redotPayConversionFeePct,
              bkashCashOutPct: profile.bkashCashOutPct,
              bkashCashOutFixedBdt: profile.bkashCashOutFixedBdt,
              bkashSendMoneyFeeBdt: profile.bkashSendMoneyFeeBdt,
              applySendMoneyFee: profile.applySendMoneyFee,
              otherFixedChargesBdt: profile.otherFixedChargesBdt,
            },
          },
        };
      }
      if (profile.paymentMethod === 'bank_card_usd') {
        return {
          ...prev,
          calculator: {
            ...calc,
            paymentMethod: 'bank_card_usd',
            bankCardUsd: {
              ...calc.bankCardUsd,
              bankAppliedExchangeRateBdt: profile.bankAppliedExchangeRateBdt,
              fxMarkupPct: profile.fxMarkupPct,
              vatOnMarkupPct: profile.vatOnMarkupPct,
              vatOnMarkupEnabled: profile.vatOnMarkupEnabled,
              transactionTaxPct: profile.transactionTaxPct,
              transactionTaxTreatment: profile.transactionTaxTreatment,
              cardProcessingFeePct: profile.cardFeePct,
              cardProcessingFeeFixedBdt: profile.cardFeeFixedBdt,
              otherChargesBdt: profile.otherFixedChargesBdt,
            },
          },
        };
      }
      if (profile.paymentMethod === 'bank_card_bdt') {
        return {
          ...prev,
          calculator: {
            ...calc,
            paymentMethod: 'bank_card_bdt',
            bankCardBdt: {
              ...calc.bankCardBdt,
              taxPct: profile.transactionTaxPct,
              taxTreatment: profile.transactionTaxTreatment,
              bankProcessingChargeBdt: profile.bankProcessingChargeBdt,
              cardTransactionFeePct: profile.cardFeePct,
              cardTransactionFeeFixedBdt: profile.cardFeeFixedBdt,
              otherFixedChargesBdt: profile.otherFixedChargesBdt,
            },
          },
        };
      }
      return {
        ...prev,
        calculator: {
          ...calc,
          paymentMethod: profile.paymentMethod,
        },
      };
    });
  }, []);

  const upsertProfile = useCallback((profile: PaymentProfile) => {
    setState((prev) => {
      const exists = prev.profiles.some((p) => p.id === profile.id);
      let nextProfiles = exists
        ? prev.profiles.map((p) => (p.id === profile.id ? profile : p))
        : [...prev.profiles, profile];
      if (profile.isDefault) {
        nextProfiles = nextProfiles.map((p) => ({
          ...p,
          isDefault: p.id === profile.id,
        }));
      }
      return { ...prev, profiles: nextProfiles };
    });
  }, []);

  const deleteProfile = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.filter((p) => p.id !== id),
    }));
  }, []);

  const setDefaultProfile = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      profiles: prev.profiles.map((p) => ({ ...p, isDefault: p.id === id })),
    }));
  }, []);

  const upsertProduct = useCallback((product: ProductRecord) => {
    setState((prev) => {
      const exists = prev.products.some((p) => p.id === product.id);
      return {
        ...prev,
        products: exists
          ? prev.products.map((p) => (p.id === product.id ? product : p))
          : [product, ...prev.products],
      };
    });
  }, []);

  const deleteProduct = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
    }));
  }, []);

  const addTransaction = useCallback((tx: TransactionRecord) => {
    setState((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
    }));
  }, []);

  const updateTransaction = useCallback((tx: TransactionRecord) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((item) =>
        item.id === tx.id ? tx : item
      ),
    }));
  }, []);

  const deleteTransaction = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((item) => item.id !== id),
    }));
  }, []);

  const restoreState = useCallback((next: DollarKothayKotoState) => {
    setState(next);
  }, []);

  const resetAllToDefaults = useCallback(() => {
    setState(INITIAL_PERSISTED_STATE);
  }, []);

  return {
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
    defaultSettings: DEFAULT_SETTINGS,
  };
}
