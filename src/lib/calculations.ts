import Decimal from 'decimal.js';
import type {
  BankCardBdtConfig,
  BankCardUsdConfig,
  CalculationLineItem,
  ComparisonRow,
  CustomMethodConfig,
  FeeItem,
  GlobalSettings,
  PaymentMethodId,
  PriceRoundingRule,
  ProductPricingResult,
  ProductRecord,
  RedotPayConfig,
  StoreLocalBdtConfig,
  TaxInclusion,
  TaxItem,
  TransactionMode,
  TransactionRecord,
  UniversalCalculationResult,
  UniversalCalculatorInput,
} from './types';
import { PAYMENT_METHOD_SHORT_LABELS } from './defaults';

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

const ZERO = new Decimal(0);
const HUNDRED = new Decimal(100);

export function d(value: number | string | null | undefined): Decimal {
  if (value === null || value === undefined || value === '') return ZERO;
  try {
    const dec = new Decimal(value);
    return dec.isFinite() ? dec : ZERO;
  } catch {
    return ZERO;
  }
}

export function roundMoney(value: Decimal | number, dp = 2): number {
  const dec = value instanceof Decimal ? value : d(value);
  return dec.toDecimalPlaces(dp, Decimal.ROUND_HALF_UP).toNumber();
}

export function roundToStep(
  value: Decimal,
  rule: PriceRoundingRule,
  customStep = 1
): Decimal {
  if (rule === 'none') return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const stepMap: Record<Exclude<PriceRoundingRule, 'none' | 'custom'>, number> = {
    nearest_1: 1,
    nearest_5: 5,
    nearest_10: 10,
    nearest_50: 50,
  };
  const stepNum =
    rule === 'custom' ? Math.max(0.01, customStep || 1) : stepMap[rule];
  const step = new Decimal(stepNum);
  return value.div(step).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).mul(step);
}

function isTaxAddedToTotal(inclusion: TaxInclusion): boolean {
  return (
    inclusion === 'added_at_checkout' ||
    inclusion === 'added_by_bank' ||
    inclusion === 'added_by_payment_provider'
  );
}

function resolveTaxOnAmount(
  baseAmount: Decimal,
  pct: number,
  inclusion: TaxInclusion
): { added: Decimal; includedInfo: Decimal; isUnverified: boolean } {
  const rate = d(pct);
  if (rate.lte(0) || baseAmount.lte(0)) {
    return {
      added: ZERO,
      includedInfo: ZERO,
      isUnverified: inclusion === 'unknown_needs_verification',
    };
  }
  if (inclusion === 'included_in_displayed_price') {
    const includedInfo = baseAmount.mul(rate).div(HUNDRED.plus(rate));
    return { added: ZERO, includedInfo, isUnverified: false };
  }
  if (isTaxAddedToTotal(inclusion)) {
    return {
      added: baseAmount.mul(rate).div(HUNDRED),
      includedInfo: ZERO,
      isUnverified: false,
    };
  }
  return {
    added: ZERO,
    includedInfo: ZERO,
    isUnverified: inclusion === 'unknown_needs_verification',
  };
}

interface ExtraChargesContext {
  productPriceBdt: Decimal;
  merchantUsdBdt: Decimal;
  paymentProcessingFeeBdt: Decimal;
  currencyMarkupBdt: Decimal;
  cardFeeBdt: Decimal;
  subtotalBeforeTaxBdt: Decimal;
  hasAuthoritativeTotal: boolean;
}

function computeExtraFeesAndTaxes(
  extraFees: FeeItem[],
  extraTaxes: TaxItem[],
  ctx: ExtraChargesContext
): {
  extraFeesTotal: Decimal;
  supplierTaxAdded: Decimal;
  bankTaxAdded: Decimal;
  providerTaxAdded: Decimal;
  includedTaxInfo: Decimal;
  hasUnverifiedTax: boolean;
  hasEstimateItem: boolean;
  warnings: string[];
  lineItems: CalculationLineItem[];
} {
  let extraFeesTotal = ZERO;
  let supplierTaxAdded = ZERO;
  let bankTaxAdded = ZERO;
  let providerTaxAdded = ZERO;
  let includedTaxInfo = ZERO;
  let hasUnverifiedTax = false;
  let hasEstimateItem = false;
  const warnings: string[] = [];
  const lineItems: CalculationLineItem[] = [];

  for (const fee of extraFees) {
    if (!fee.enabled) continue;
    if (fee.includedInAuthoritativeTotal && ctx.hasAuthoritativeTotal) {
      lineItems.push({
        id: `extra-fee-${fee.id}`,
        label: `${fee.name} (Already in final amount)`,
        amountBdt: 0,
        formulaNote: 'Excluded from add-on sum to prevent double-counting',
        group: 'informational',
        isEstimate: Boolean(fee.isEstimate),
        isIncludedOnly: true,
      });
      continue;
    }

    const baseVal =
      fee.base === 'merchant_usd_bdt'
        ? ctx.merchantUsdBdt
        : fee.base === 'subtotal'
          ? ctx.subtotalBeforeTaxBdt
          : ctx.productPriceBdt;

    let feeAmount = ZERO;
    if (fee.mode === 'percentage' || fee.mode === 'percentage_plus_fixed') {
      feeAmount = feeAmount.plus(baseVal.mul(d(fee.percentage)).div(HUNDRED));
    }
    if (fee.mode === 'fixed' || fee.mode === 'percentage_plus_fixed') {
      feeAmount = feeAmount.plus(d(fee.fixedAmountBdt));
    }

    if (fee.isEstimate) hasEstimateItem = true;
    extraFeesTotal = extraFeesTotal.plus(feeAmount);
    lineItems.push({
      id: `extra-fee-${fee.id}`,
      label: fee.name,
      amountBdt: roundMoney(feeAmount),
      formulaNote:
        fee.mode === 'fixed'
          ? `Fixed ৳${roundMoney(d(fee.fixedAmountBdt)).toFixed(2)}`
          : fee.mode === 'percentage'
            ? `${fee.percentage}% on ৳${roundMoney(baseVal).toFixed(2)}`
            : `${fee.percentage}% + ৳${roundMoney(d(fee.fixedAmountBdt)).toFixed(2)}`,
      group: 'other',
      isEstimate: Boolean(fee.isEstimate),
    });
  }

  for (const tax of extraTaxes) {
    if (!tax.enabled) continue;

    if (tax.inclusion === 'unknown_needs_verification') {
      hasUnverifiedTax = true;
      warnings.push(
        `Tax "${tax.name}" is marked Unverified — ৳0.00 added instead of assuming 15%.`
      );
      lineItems.push({
        id: `extra-tax-${tax.id}`,
        label: `${tax.name} (Unverified)`,
        amountBdt: 0,
        formulaNote: 'Needs verification — not assumed or added automatically',
        group: 'informational',
        isEstimate: true,
        isIncludedOnly: true,
      });
      continue;
    }

    if (tax.inclusion === 'not_applicable') continue;

    if (ctx.hasAuthoritativeTotal && isTaxAddedToTotal(tax.inclusion)) {
      warnings.push(
        `Authoritative final checkout amount is active while "${tax.name}" is set to be added separately — verify it is not already included.`
      );
    }

    const baseVal =
      tax.base === 'payment_processing_fee'
        ? ctx.paymentProcessingFeeBdt
        : tax.base === 'currency_markup'
          ? ctx.currencyMarkupBdt
          : tax.base === 'card_fee'
            ? ctx.cardFeeBdt
            : tax.base === 'subtotal_before_tax'
              ? ctx.subtotalBeforeTaxBdt.plus(extraFeesTotal)
              : ctx.productPriceBdt;

    if (tax.inclusion === 'included_in_displayed_price') {
      const includedAmt =
        tax.mode === 'fixed'
          ? d(tax.fixedAmountBdt)
          : baseVal.mul(d(tax.percentage)).div(HUNDRED.plus(d(tax.percentage)));
      includedTaxInfo = includedTaxInfo.plus(includedAmt);
      lineItems.push({
        id: `extra-tax-${tax.id}`,
        label: `${tax.name} (Included in price)`,
        amountBdt: roundMoney(includedAmt),
        formulaNote:
          tax.mode === 'fixed'
            ? 'Included fixed tax (not added again)'
            : `Extracted ${tax.percentage}% portion: price × ${tax.percentage} / ${100 + tax.percentage}`,
        group: 'informational',
        isEstimate: Boolean(tax.isEstimate),
        isIncludedOnly: true,
      });
      continue;
    }

    const taxAmt =
      tax.mode === 'fixed'
        ? d(tax.fixedAmountBdt)
        : baseVal.mul(d(tax.percentage)).div(HUNDRED);

    if (tax.isEstimate) hasEstimateItem = true;
    if (tax.category === 'supplier_tax') supplierTaxAdded = supplierTaxAdded.plus(taxAmt);
    else if (tax.category === 'bank_tax') bankTaxAdded = bankTaxAdded.plus(taxAmt);
    else providerTaxAdded = providerTaxAdded.plus(taxAmt);

    lineItems.push({
      id: `extra-tax-${tax.id}`,
      label: tax.name,
      amountBdt: roundMoney(taxAmt),
      formulaNote:
        tax.mode === 'fixed'
          ? `Fixed ${tax.category.replace('_', ' ')}`
          : `${tax.percentage}% on ৳${roundMoney(baseVal).toFixed(2)}`,
      group: 'tax',
      isEstimate: Boolean(tax.isEstimate),
    });
  }

  return {
    extraFeesTotal,
    supplierTaxAdded,
    bankTaxAdded,
    providerTaxAdded,
    includedTaxInfo,
    hasUnverifiedTax,
    hasEstimateItem,
    warnings,
    lineItems,
  };
}

export function calculateRedotPay(
  config: RedotPayConfig,
  mode: TransactionMode,
  extraTaxes: TaxItem[] = [],
  extraFees: FeeItem[] = []
): UniversalCalculationResult {
  const usdtRate = d(config.usdtBuyRateBdt);
  const isActual = mode === 'actual';
  const isByBdt = config.inputMode === 'by_bdt';
  const sendMoney = config.applySendMoneyFee ? d(config.bkashSendMoneyFeeBdt) : ZERO;
  const networkCharge = d(config.additionalNetworkChargeBdt);
  const otherFixed = d(config.otherFixedChargesBdt);
  const cashOutPct =
    config.bkashCashOutBase === 'none' ? ZERO : d(config.bkashCashOutPct);
  const cashOutFixedFee =
    config.bkashCashOutBase === 'none' ? ZERO : d(config.bkashCashOutFixedBdt);
  const extraWarnings: string[] = [];

  let merchantUsd: Decimal;
  let usdtRequired: Decimal;
  let effectiveFactor: Decimal;
  let usdtCostBdt: Decimal;
  let pureUsdBaseBdt: Decimal;
  let conversionSpreadBdt: Decimal;
  let cashOutBase: Decimal;
  let totalCashOut: Decimal;

  if (isByBdt) {
    const bdtBudget = d(config.bdtPurchaseAmount ?? 500);
    if (config.deductChargesFromBdtBudget) {
      const divisor = new Decimal(1).plus(cashOutPct.div(HUNDRED));
      if (config.bkashCashOutBase === 'usdt_plus_send_money') {
        usdtCostBdt = Decimal.max(
          ZERO,
          bdtBudget
            .minus(cashOutFixedFee)
            .minus(networkCharge)
            .minus(otherFixed)
            .div(divisor)
            .minus(sendMoney)
        );
        cashOutBase = usdtCostBdt.plus(sendMoney);
      } else {
        usdtCostBdt = Decimal.max(
          ZERO,
          bdtBudget
            .minus(sendMoney)
            .minus(cashOutFixedFee)
            .minus(networkCharge)
            .minus(otherFixed)
            .div(divisor)
        );
        cashOutBase =
          config.bkashCashOutBase === 'none' ? ZERO : usdtCostBdt;
      }
      if (usdtCostBdt.lte(0) && bdtBudget.gt(0)) {
        extraWarnings.push(
          'BDT budget is too small to cover fixed funding fees.'
        );
      }
    } else {
      usdtCostBdt = bdtBudget;
      cashOutBase =
        config.bkashCashOutBase === 'none'
          ? ZERO
          : config.bkashCashOutBase === 'usdt_plus_send_money'
            ? usdtCostBdt.plus(sendMoney)
            : usdtCostBdt;
    }

    totalCashOut = cashOutBase.mul(cashOutPct).div(HUNDRED).plus(cashOutFixedFee);
    usdtRequired = usdtRate.gt(0) ? usdtCostBdt.div(usdtRate) : ZERO;
    effectiveFactor = Decimal.max(
      new Decimal(1),
      HUNDRED.plus(d(config.redotPayConversionFeePct)).div(HUNDRED)
    );
    merchantUsd = effectiveFactor.gt(0)
      ? usdtRequired.div(effectiveFactor)
      : usdtRequired;
    pureUsdBaseBdt = merchantUsd.mul(usdtRate);
    conversionSpreadBdt = usdtCostBdt.minus(pureUsdBaseBdt);
  } else {
    merchantUsd = d(config.merchantUsdAmount);
    usdtRequired = isActual
      ? d(config.actualUsdtDeducted)
      : merchantUsd.mul(
          Decimal.max(ZERO, HUNDRED.plus(d(config.redotPayConversionFeePct))).div(
            HUNDRED
          )
        );

    effectiveFactor =
      merchantUsd.gt(0) ? usdtRequired.div(merchantUsd) : new Decimal(1);

    usdtCostBdt = usdtRequired.mul(usdtRate);
    pureUsdBaseBdt = merchantUsd.mul(usdtRate);
    conversionSpreadBdt = usdtCostBdt.minus(pureUsdBaseBdt);

    cashOutBase =
      config.bkashCashOutBase === 'none'
        ? ZERO
        : config.bkashCashOutBase === 'usdt_plus_send_money'
          ? usdtCostBdt.plus(sendMoney)
          : usdtCostBdt;

    const cashOutPctFee = cashOutBase.mul(cashOutPct).div(HUNDRED);
    totalCashOut = cashOutPctFee.plus(cashOutFixedFee);
  }

  const subtotalBeforeExtra = usdtCostBdt
    .plus(totalCashOut)
    .plus(sendMoney)
    .plus(networkCharge)
    .plus(otherFixed);

  const extras = computeExtraFeesAndTaxes(extraFees, extraTaxes, {
    productPriceBdt: usdtCostBdt,
    merchantUsdBdt: pureUsdBaseBdt,
    paymentProcessingFeeBdt: totalCashOut.plus(sendMoney).plus(networkCharge),
    currencyMarkupBdt: Decimal.max(ZERO, conversionSpreadBdt),
    cardFeeBdt: networkCharge,
    subtotalBeforeTaxBdt: subtotalBeforeExtra,
    hasAuthoritativeTotal: false,
  });

  const totalTax = extras.supplierTaxAdded
    .plus(extras.bankTaxAdded)
    .plus(extras.providerTaxAdded);

  const totalAcquisitionCost = subtotalBeforeExtra
    .plus(extras.extraFeesTotal)
    .plus(totalTax);

  const totalWithCashOutBeforeSendMoney = usdtCostBdt.plus(totalCashOut);
  const effectiveRateBeforeBkash = merchantUsd.gt(0)
    ? roundMoney(usdtCostBdt.div(merchantUsd), 4)
    : null;
  const effectiveBdtPerUsd = merchantUsd.gt(0)
    ? roundMoney(totalAcquisitionCost.div(merchantUsd), 2)
    : null;

  const breakdown: CalculationLineItem[] = isByBdt
    ? [
        {
          id: 'redotpay-bdt-usdt',
          label: `USDT Purchased (৳${roundMoney(usdtCostBdt).toFixed(2)} ÷ ৳${roundMoney(usdtRate).toFixed(2)})`,
          amountBdt: roundMoney(usdtCostBdt),
          formulaNote: `Receives ${roundMoney(usdtRequired, 4)} USDT (~$${roundMoney(merchantUsd).toFixed(2)} USD spending power)`,
          group: 'base',
          isEstimate: false,
        },
        ...(conversionSpreadBdt.gt(0)
          ? [
              {
                id: 'redotpay-conversion-spread-info',
                label: `Included RedotPay Conversion Spread (${config.redotPayConversionFeePct}%)`,
                amountBdt: roundMoney(conversionSpreadBdt),
                formulaNote: `Reduces $${roundMoney(usdtRequired).toFixed(2)} USDT to $${roundMoney(merchantUsd).toFixed(2)} merchant USD`,
                group: 'informational' as const,
                isEstimate: true,
                isIncludedOnly: true,
              },
            ]
          : []),
      ]
    : [
        {
          id: 'redotpay-pure-base',
          label: 'Merchant USD at USDT Rate',
          amountBdt: roundMoney(pureUsdBaseBdt),
          formulaNote: `$${roundMoney(merchantUsd).toFixed(2)} × ৳${roundMoney(usdtRate).toFixed(2)}`,
          group: 'base',
          isEstimate: !isActual,
        },
        {
          id: 'redotpay-conversion-spread',
          label: isActual
            ? `RedotPay Conversion Spread (${roundMoney(effectiveFactor, 4)}x)`
            : `RedotPay Conversion Fee (${config.redotPayConversionFeePct}%)`,
          amountBdt: roundMoney(conversionSpreadBdt),
          formulaNote: `${roundMoney(usdtRequired.minus(merchantUsd), 4)} USDT × ৳${roundMoney(usdtRate).toFixed(2)}`,
          group: 'conversion',
          isEstimate: !isActual,
        },
      ];

  if (totalCashOut.gt(0)) {
    breakdown.push({
      id: 'bkash-cashout',
      label: `bKash Cash-Out (${config.bkashCashOutPct}%${cashOutFixedFee.gt(0) ? ` + ৳${roundMoney(cashOutFixedFee).toFixed(2)}` : ''})`,
      amountBdt: roundMoney(totalCashOut),
      formulaNote: `On ৳${roundMoney(cashOutBase).toFixed(2)} base`,
      group: 'cashout',
      isEstimate: false,
    });
  }

  if (sendMoney.gt(0)) {
    breakdown.push({
      id: 'bkash-send-money',
      label: 'bKash Send Money Fee',
      amountBdt: roundMoney(sendMoney),
      formulaNote: 'Fixed transfer fee',
      group: 'send_money',
      isEstimate: false,
    });
  }

  if (networkCharge.gt(0)) {
    breakdown.push({
      id: 'network-charge',
      label: 'Additional Network / Card Charge',
      amountBdt: roundMoney(networkCharge),
      formulaNote: 'User-entered provider charge',
      group: 'other',
      isEstimate: !isActual,
    });
  }

  if (otherFixed.gt(0)) {
    breakdown.push({
      id: 'other-fixed',
      label: 'Other Fixed Charges',
      amountBdt: roundMoney(otherFixed),
      formulaNote: 'User-entered fixed fee',
      group: 'other',
      isEstimate: !isActual,
    });
  }

  breakdown.push(...extras.lineItems);

  return {
    paymentMethod: 'redotpay',
    mode,
    merchantUsdAmount: roundMoney(merchantUsd),
    usdtRequired: roundMoney(usdtRequired, 4),
    effectiveConversionFactor: roundMoney(effectiveFactor, 4),
    baseCostBdt: roundMoney(pureUsdBaseBdt),
    conversionChargesBdt: roundMoney(conversionSpreadBdt),
    cashOutChargesBdt: roundMoney(totalCashOut),
    sendMoneyFeeBdt: roundMoney(sendMoney),
    bankChargesBdt: 0,
    cardFeesBdt: roundMoney(networkCharge),
    supplierTaxBdt: roundMoney(extras.supplierTaxAdded),
    bankTaxBdt: roundMoney(extras.bankTaxAdded),
    providerTaxBdt: roundMoney(extras.providerTaxAdded),
    totalTaxBdt: roundMoney(totalTax),
    includedTaxInformationalBdt: roundMoney(extras.includedTaxInfo),
    otherChargesBdt: roundMoney(otherFixed.plus(extras.extraFeesTotal)),
    totalBeforeBkashFeesBdt: roundMoney(usdtCostBdt),
    totalWithCashOutBeforeSendMoneyBdt: roundMoney(totalWithCashOutBeforeSendMoney),
    effectiveRateBeforeBkash:
      effectiveRateBeforeBkash !== null ? roundMoney(effectiveRateBeforeBkash) : null,
    totalAcquisitionCostBdt: roundMoney(totalAcquisitionCost),
    effectiveBdtPerUsd,
    costBasis: !isActual && !isByBdt ? 'estimated' : extras.hasEstimateItem ? 'mixed' : 'actual',
    hasUnverifiedTax: extras.hasUnverifiedTax,
    warnings: [...extraWarnings, ...extras.warnings],
    breakdown,
  };
}

export function calculateBankCardBdt(
  config: BankCardBdtConfig,
  mode: TransactionMode,
  extraTaxes: TaxItem[] = [],
  extraFees: FeeItem[] = []
): UniversalCalculationResult {
  const displayed = d(config.displayedBdtPrice);
  const finalAmount =
    config.finalCheckoutAmountBdt !== null && config.finalCheckoutAmountBdt > 0
      ? d(config.finalCheckoutAmountBdt)
      : null;
  const authoritativeActive =
    Boolean(config.useFinalCheckoutAsAuthoritative && finalAmount !== null);

  const baseCost = authoritativeActive && finalAmount ? finalAmount : displayed;

  const warnings: string[] = [];
  const breakdown: CalculationLineItem[] = [
    {
      id: 'bdt-base',
      label: authoritativeActive
        ? 'Authoritative Final Bank-Charged Amount'
        : 'Merchant Displayed BDT Price',
      amountBdt: roundMoney(baseCost),
      formulaNote: authoritativeActive
        ? 'Used directly — already reflects checkout taxes/charges unless marked separate'
        : 'Local BDT price (no USD conversion applied)',
      group: 'base',
      isEstimate: mode === 'estimated',
    },
  ];

  let vatAdded = ZERO;
  let taxAdded = ZERO;
  let includedTaxInfo = ZERO;
  let hasUnverifiedTax = false;

  if (!authoritativeActive) {
    const vatRes = resolveTaxOnAmount(displayed, config.vatPct, config.vatTreatment);
    vatAdded = vatRes.added;
    includedTaxInfo = includedTaxInfo.plus(vatRes.includedInfo);
    if (vatRes.isUnverified) {
      hasUnverifiedTax = true;
      warnings.push('VAT treatment is marked Unverified — not added automatically.');
    }
    if (vatRes.includedInfo.gt(0)) {
      breakdown.push({
        id: 'bdt-vat-included',
        label: `VAT Included in Displayed Price (${config.vatPct}%)`,
        amountBdt: roundMoney(vatRes.includedInfo),
        formulaNote: 'Already included — ৳0.00 added on top',
        group: 'informational',
        isEstimate: false,
        isIncludedOnly: true,
      });
    } else if (vatAdded.gt(0)) {
      breakdown.push({
        id: 'bdt-vat-added',
        label: `VAT (${config.vatPct}%)`,
        amountBdt: roundMoney(vatAdded),
        formulaNote: `${config.vatPct}% on ৳${roundMoney(displayed).toFixed(2)}`,
        group: 'tax',
        isEstimate: mode === 'estimated',
      });
    }

    const taxRes = resolveTaxOnAmount(displayed, config.taxPct, config.taxTreatment);
    taxAdded = taxRes.added;
    includedTaxInfo = includedTaxInfo.plus(taxRes.includedInfo);
    if (taxRes.isUnverified) {
      hasUnverifiedTax = true;
      warnings.push('Additional tax treatment is marked Unverified — not added.');
    }
    if (taxRes.includedInfo.gt(0)) {
      breakdown.push({
        id: 'bdt-tax-included',
        label: `Tax Included in Displayed Price (${config.taxPct}%)`,
        amountBdt: roundMoney(taxRes.includedInfo),
        formulaNote: 'Already included — ৳0.00 added on top',
        group: 'informational',
        isEstimate: false,
        isIncludedOnly: true,
      });
    } else if (taxAdded.gt(0)) {
      breakdown.push({
        id: 'bdt-tax-added',
        label: `Additional Tax (${config.taxPct}%)`,
        amountBdt: roundMoney(taxAdded),
        formulaNote: `${config.taxPct}% on ৳${roundMoney(displayed).toFixed(2)}`,
        group: 'tax',
        isEstimate: mode === 'estimated',
      });
    }
  } else {
    if (isTaxAddedToTotal(config.vatTreatment) && config.vatPct > 0) {
      warnings.push(
        'Authoritative final bank amount is active, so checkout VAT was not added again.'
      );
    }
  }

  const bankCharge =
    authoritativeActive && config.bankProcessingAlreadyIncluded
      ? ZERO
      : d(config.bankProcessingChargeBdt);
  if (bankCharge.gt(0)) {
    breakdown.push({
      id: 'bdt-bank-processing',
      label: 'Bank Processing Charge',
      amountBdt: roundMoney(bankCharge),
      formulaNote: 'Added outside final checkout amount',
      group: 'bank_card',
      isEstimate: mode === 'estimated',
    });
  }

  const cardFee =
    authoritativeActive && config.cardFeeAlreadyIncluded
      ? ZERO
      : baseCost
          .mul(d(config.cardTransactionFeePct))
          .div(HUNDRED)
          .plus(d(config.cardTransactionFeeFixedBdt));
  if (cardFee.gt(0)) {
    breakdown.push({
      id: 'bdt-card-fee',
      label: 'Card Transaction Fee',
      amountBdt: roundMoney(cardFee),
      formulaNote: `${config.cardTransactionFeePct}% + ৳${roundMoney(d(config.cardTransactionFeeFixedBdt)).toFixed(2)}`,
      group: 'bank_card',
      isEstimate: mode === 'estimated',
    });
  }

  const otherFixed =
    authoritativeActive && config.otherChargesAlreadyIncluded
      ? ZERO
      : d(config.otherFixedChargesBdt);
  if (otherFixed.gt(0)) {
    breakdown.push({
      id: 'bdt-other-fixed',
      label: 'Other Fixed Charges',
      amountBdt: roundMoney(otherFixed),
      formulaNote: 'Separately added fixed fee',
      group: 'other',
      isEstimate: mode === 'estimated',
    });
  }

  const subtotalBeforeExtra = baseCost
    .plus(bankCharge)
    .plus(cardFee)
    .plus(otherFixed)
    .plus(vatAdded)
    .plus(taxAdded);

  const extras = computeExtraFeesAndTaxes(extraFees, extraTaxes, {
    productPriceBdt: baseCost,
    merchantUsdBdt: baseCost,
    paymentProcessingFeeBdt: bankCharge.plus(cardFee),
    currencyMarkupBdt: ZERO,
    cardFeeBdt: cardFee,
    subtotalBeforeTaxBdt: subtotalBeforeExtra,
    hasAuthoritativeTotal: authoritativeActive,
  });

  if (extras.hasUnverifiedTax) hasUnverifiedTax = true;
  warnings.push(...extras.warnings);
  breakdown.push(...extras.lineItems);

  const supplierTax = vatAdded.plus(extras.supplierTaxAdded);
  const bankTax = taxAdded.plus(extras.bankTaxAdded);
  const providerTax = extras.providerTaxAdded;
  const totalTax = supplierTax.plus(bankTax).plus(providerTax);
  const totalAcquisition = subtotalBeforeExtra
    .plus(extras.extraFeesTotal)
    .plus(extras.supplierTaxAdded)
    .plus(extras.bankTaxAdded)
    .plus(extras.providerTaxAdded);

  const refUsd =
    config.referenceUsdAmount !== null && config.referenceUsdAmount > 0
      ? d(config.referenceUsdAmount)
      : null;

  return {
    paymentMethod: 'bank_card_bdt',
    mode,
    merchantUsdAmount: refUsd ? roundMoney(refUsd) : null,
    usdtRequired: null,
    effectiveConversionFactor: null,
    baseCostBdt: roundMoney(baseCost),
    conversionChargesBdt: 0,
    cashOutChargesBdt: 0,
    sendMoneyFeeBdt: 0,
    bankChargesBdt: roundMoney(bankCharge),
    cardFeesBdt: roundMoney(cardFee),
    supplierTaxBdt: roundMoney(supplierTax),
    bankTaxBdt: roundMoney(bankTax),
    providerTaxBdt: roundMoney(providerTax),
    totalTaxBdt: roundMoney(totalTax),
    includedTaxInformationalBdt: roundMoney(includedTaxInfo.plus(extras.includedTaxInfo)),
    otherChargesBdt: roundMoney(otherFixed.plus(extras.extraFeesTotal)),
    totalBeforeBkashFeesBdt: null,
    totalWithCashOutBeforeSendMoneyBdt: null,
    effectiveRateBeforeBkash: null,
    totalAcquisitionCostBdt: roundMoney(totalAcquisition),
    effectiveBdtPerUsd:
      refUsd && refUsd.gt(0) ? roundMoney(totalAcquisition.div(refUsd)) : null,
    costBasis:
      authoritativeActive && mode === 'actual'
        ? extras.hasEstimateItem
          ? 'mixed'
          : 'actual'
        : mode === 'estimated'
          ? 'estimated'
          : 'actual',
    hasUnverifiedTax,
    warnings,
    breakdown,
  };
}

export function calculateBankCardUsd(
  config: BankCardUsdConfig,
  mode: TransactionMode,
  extraTaxes: TaxItem[] = [],
  extraFees: FeeItem[] = []
): UniversalCalculationResult {
  const merchantUsd = d(config.merchantUsdAmount);
  const bankRate = d(config.bankAppliedExchangeRateBdt);
  const baseBdt = merchantUsd.mul(bankRate);
  const currencyMarkup = baseBdt.mul(d(config.fxMarkupPct)).div(HUNDRED);
  const vatOnMarkup = config.vatOnMarkupEnabled
    ? currencyMarkup.mul(d(config.vatOnMarkupPct)).div(HUNDRED)
    : ZERO;

  const warnings: string[] = [];
  const breakdown: CalculationLineItem[] = [
    {
      id: 'usd-card-base',
      label: 'Base BDT Equivalent',
      amountBdt: roundMoney(baseBdt),
      formulaNote: `$${roundMoney(merchantUsd).toFixed(2)} × ৳${roundMoney(bankRate).toFixed(2)} bank rate`,
      group: 'base',
      isEstimate: mode === 'estimated',
    },
  ];

  if (currencyMarkup.gt(0)) {
    breakdown.push({
      id: 'usd-card-markup',
      label: `Foreign Currency Markup (${config.fxMarkupPct}%)`,
      amountBdt: roundMoney(currencyMarkup),
      formulaNote: `${config.fxMarkupPct}% of ৳${roundMoney(baseBdt).toFixed(2)}`,
      group: 'conversion',
      isEstimate: mode === 'estimated',
    });
  }

  if (vatOnMarkup.gt(0)) {
    breakdown.push({
      id: 'usd-card-vat-markup',
      label: `VAT on Currency Markup (${config.vatOnMarkupPct}%)`,
      amountBdt: roundMoney(vatOnMarkup),
      formulaNote: `${config.vatOnMarkupPct}% of ৳${roundMoney(currencyMarkup).toFixed(2)} markup`,
      group: 'tax',
      isEstimate: mode === 'estimated',
    });
  }

  const txTaxRes = resolveTaxOnAmount(
    baseBdt,
    config.transactionTaxPct,
    config.transactionTaxTreatment
  );
  let hasUnverifiedTax = txTaxRes.isUnverified;
  if (txTaxRes.isUnverified) {
    warnings.push(
      'Bank transaction tax treatment is marked Unverified — ৳0.00 added instead of assuming 15%.'
    );
    breakdown.push({
      id: 'usd-card-tx-tax-unverified',
      label: 'Transaction Tax / VAT (Unverified)',
      amountBdt: 0,
      formulaNote: 'Needs verification against bank statement — not assumed',
      group: 'informational',
      isEstimate: true,
      isIncludedOnly: true,
    });
  } else if (txTaxRes.includedInfo.gt(0)) {
    breakdown.push({
      id: 'usd-card-tx-tax-included',
      label: `Transaction Tax Included (${config.transactionTaxPct}%)`,
      amountBdt: roundMoney(txTaxRes.includedInfo),
      formulaNote: 'Already included in price — not added again',
      group: 'informational',
      isEstimate: false,
      isIncludedOnly: true,
    });
  } else if (txTaxRes.added.gt(0)) {
    breakdown.push({
      id: 'usd-card-tx-tax',
      label: `Transaction Tax / VAT (${config.transactionTaxPct}%)`,
      amountBdt: roundMoney(txTaxRes.added),
      formulaNote: `${config.transactionTaxPct}% on ৳${roundMoney(baseBdt).toFixed(2)}`,
      group: 'tax',
      isEstimate: mode === 'estimated',
    });
  }

  const cardFee = baseBdt
    .mul(d(config.cardProcessingFeePct))
    .div(HUNDRED)
    .plus(d(config.cardProcessingFeeFixedBdt));
  if (cardFee.gt(0)) {
    breakdown.push({
      id: 'usd-card-processing',
      label: 'Card Processing Fee',
      amountBdt: roundMoney(cardFee),
      formulaNote: `${config.cardProcessingFeePct}% + ৳${roundMoney(d(config.cardProcessingFeeFixedBdt)).toFixed(2)}`,
      group: 'bank_card',
      isEstimate: mode === 'estimated',
    });
  }

  const otherCharges = d(config.otherChargesBdt);
  if (otherCharges.gt(0)) {
    breakdown.push({
      id: 'usd-card-other',
      label: 'Other Fixed Charges',
      amountBdt: roundMoney(otherCharges),
      formulaNote: 'User-entered bank/card charge',
      group: 'other',
      isEstimate: mode === 'estimated',
    });
  }

  const subtotalBeforeExtra = baseBdt
    .plus(currencyMarkup)
    .plus(vatOnMarkup)
    .plus(txTaxRes.added)
    .plus(cardFee)
    .plus(otherCharges);

  const extras = computeExtraFeesAndTaxes(extraFees, extraTaxes, {
    productPriceBdt: baseBdt,
    merchantUsdBdt: baseBdt,
    paymentProcessingFeeBdt: cardFee,
    currencyMarkupBdt: currencyMarkup,
    cardFeeBdt: cardFee,
    subtotalBeforeTaxBdt: subtotalBeforeExtra,
    hasAuthoritativeTotal: false,
  });

  if (extras.hasUnverifiedTax) hasUnverifiedTax = true;
  warnings.push(...extras.warnings);
  breakdown.push(...extras.lineItems);

  const bankTax = vatOnMarkup.plus(txTaxRes.added).plus(extras.bankTaxAdded);
  const supplierTax = extras.supplierTaxAdded;
  const providerTax = extras.providerTaxAdded;
  const totalTax = bankTax.plus(supplierTax).plus(providerTax);
  const totalCost = subtotalBeforeExtra
    .plus(extras.extraFeesTotal)
    .plus(extras.supplierTaxAdded)
    .plus(extras.bankTaxAdded)
    .plus(extras.providerTaxAdded);

  return {
    paymentMethod: 'bank_card_usd',
    mode,
    merchantUsdAmount: roundMoney(merchantUsd),
    usdtRequired: null,
    effectiveConversionFactor: null,
    baseCostBdt: roundMoney(baseBdt),
    conversionChargesBdt: roundMoney(currencyMarkup),
    cashOutChargesBdt: 0,
    sendMoneyFeeBdt: 0,
    bankChargesBdt: 0,
    cardFeesBdt: roundMoney(cardFee),
    supplierTaxBdt: roundMoney(supplierTax),
    bankTaxBdt: roundMoney(bankTax),
    providerTaxBdt: roundMoney(providerTax),
    totalTaxBdt: roundMoney(totalTax),
    includedTaxInformationalBdt: roundMoney(
      txTaxRes.includedInfo.plus(extras.includedTaxInfo)
    ),
    otherChargesBdt: roundMoney(otherCharges.plus(extras.extraFeesTotal)),
    totalBeforeBkashFeesBdt: null,
    totalWithCashOutBeforeSendMoneyBdt: null,
    effectiveRateBeforeBkash: null,
    totalAcquisitionCostBdt: roundMoney(totalCost),
    effectiveBdtPerUsd: merchantUsd.gt(0)
      ? roundMoney(totalCost.div(merchantUsd))
      : null,
    costBasis: mode === 'estimated' ? 'estimated' : extras.hasEstimateItem ? 'mixed' : 'actual',
    hasUnverifiedTax,
    warnings,
    breakdown,
  };
}

export function calculateStoreLocalBdt(
  methodId: 'google_play_bdt' | 'apple_app_store_bdt',
  config: StoreLocalBdtConfig,
  mode: TransactionMode,
  extraTaxes: TaxItem[] = [],
  extraFees: FeeItem[] = []
): UniversalCalculationResult {
  const displayed = d(config.displayedBdtPrice);
  const finalAmount =
    config.finalCheckoutAmountBdt !== null && config.finalCheckoutAmountBdt > 0
      ? d(config.finalCheckoutAmountBdt)
      : null;
  const authoritativeActive = Boolean(
    config.useFinalCheckoutAsAuthoritative && finalAmount !== null
  );

  const baseCost = authoritativeActive && finalAmount ? finalAmount : displayed;
  const storeName = methodId === 'google_play_bdt' ? 'Google Play' : 'Apple App Store';
  const warnings: string[] = [];
  const breakdown: CalculationLineItem[] = [
    {
      id: `${methodId}-base`,
      label: authoritativeActive
        ? `${storeName} Final Charged BDT`
        : `${storeName} Displayed Local BDT`,
      amountBdt: roundMoney(baseCost),
      formulaNote: 'Localized BDT billing — no USD conversion or FX markup applied',
      group: 'base',
      isEstimate: mode === 'estimated',
    },
  ];

  let separateTaxAdded = ZERO;
  let hasUnverifiedTax = config.taxInclusion === 'unknown_needs_verification';

  if (hasUnverifiedTax) {
    warnings.push(
      `${storeName} tax inclusion is marked Unverified — no extra 15% VAT assumed.`
    );
  }

  if (!authoritativeActive && isTaxAddedToTotal(config.taxInclusion)) {
    separateTaxAdded = d(config.separatelyDisplayedTaxBdt);
    if (separateTaxAdded.gt(0)) {
      breakdown.push({
        id: `${methodId}-sep-tax`,
        label: 'Separately Displayed Store Tax',
        amountBdt: roundMoney(separateTaxAdded),
        formulaNote: 'Added at checkout',
        group: 'tax',
        isEstimate: mode === 'estimated',
      });
    }
  } else if (
    config.taxInclusion === 'included_in_displayed_price' &&
    config.separatelyDisplayedTaxBdt > 0
  ) {
    breakdown.push({
      id: `${methodId}-incl-tax`,
      label: 'Store-Collected Tax (Already Included)',
      amountBdt: roundMoney(d(config.separatelyDisplayedTaxBdt)),
      formulaNote: 'Included in displayed/final BDT — not added again',
      group: 'informational',
      isEstimate: false,
      isIncludedOnly: true,
    });
  }

  const addlFee =
    authoritativeActive && config.feeAlreadyIncluded
      ? ZERO
      : baseCost
          .mul(d(config.additionalPaymentFeePct))
          .div(HUNDRED)
          .plus(d(config.additionalPaymentFeeFixedBdt));

  if (addlFee.gt(0)) {
    breakdown.push({
      id: `${methodId}-payment-fee`,
      label: 'Additional Payment / Card Fee',
      amountBdt: roundMoney(addlFee),
      formulaNote: `${config.additionalPaymentFeePct}% + ৳${roundMoney(d(config.additionalPaymentFeeFixedBdt)).toFixed(2)}`,
      group: 'bank_card',
      isEstimate: mode === 'estimated',
    });
  }

  const subtotalBeforeExtra = baseCost.plus(separateTaxAdded).plus(addlFee);
  const extras = computeExtraFeesAndTaxes(extraFees, extraTaxes, {
    productPriceBdt: baseCost,
    merchantUsdBdt: baseCost,
    paymentProcessingFeeBdt: addlFee,
    currencyMarkupBdt: ZERO,
    cardFeeBdt: addlFee,
    subtotalBeforeTaxBdt: subtotalBeforeExtra,
    hasAuthoritativeTotal: authoritativeActive,
  });

  if (extras.hasUnverifiedTax) hasUnverifiedTax = true;
  warnings.push(...extras.warnings);
  breakdown.push(...extras.lineItems);

  const supplierTax = separateTaxAdded.plus(extras.supplierTaxAdded);
  const totalTax = supplierTax.plus(extras.bankTaxAdded).plus(extras.providerTaxAdded);
  const totalCost = subtotalBeforeExtra
    .plus(extras.extraFeesTotal)
    .plus(extras.supplierTaxAdded)
    .plus(extras.bankTaxAdded)
    .plus(extras.providerTaxAdded);

  const refUsd =
    config.referenceUsdAmount !== null && config.referenceUsdAmount > 0
      ? d(config.referenceUsdAmount)
      : null;

  return {
    paymentMethod: methodId,
    mode,
    merchantUsdAmount: refUsd ? roundMoney(refUsd) : null,
    usdtRequired: null,
    effectiveConversionFactor: null,
    baseCostBdt: roundMoney(baseCost),
    conversionChargesBdt: 0,
    cashOutChargesBdt: 0,
    sendMoneyFeeBdt: 0,
    bankChargesBdt: 0,
    cardFeesBdt: roundMoney(addlFee),
    supplierTaxBdt: roundMoney(supplierTax),
    bankTaxBdt: roundMoney(extras.bankTaxAdded),
    providerTaxBdt: roundMoney(extras.providerTaxAdded),
    totalTaxBdt: roundMoney(totalTax),
    includedTaxInformationalBdt: roundMoney(extras.includedTaxInfo),
    otherChargesBdt: roundMoney(extras.extraFeesTotal),
    totalBeforeBkashFeesBdt: null,
    totalWithCashOutBeforeSendMoneyBdt: null,
    effectiveRateBeforeBkash: null,
    totalAcquisitionCostBdt: roundMoney(totalCost),
    effectiveBdtPerUsd:
      refUsd && refUsd.gt(0) ? roundMoney(totalCost.div(refUsd)) : null,
    costBasis: mode === 'estimated' ? 'estimated' : extras.hasEstimateItem ? 'mixed' : 'actual',
    hasUnverifiedTax,
    warnings,
    breakdown,
  };
}

export function calculateCustomMethod(
  config: CustomMethodConfig,
  mode: TransactionMode,
  extraTaxes: TaxItem[] = [],
  extraFees: FeeItem[] = []
): UniversalCalculationResult {
  const isUsdBasis = config.amountBasis === 'usd';
  const merchantUsd = isUsdBasis
    ? d(config.merchantUsdAmount)
    : config.referenceUsdAmount !== null && config.referenceUsdAmount > 0
      ? d(config.referenceUsdAmount)
      : null;

  const baseBdt = isUsdBasis
    ? d(config.merchantUsdAmount).mul(d(config.exchangeRateBdt))
    : d(config.merchantBdtAmount);

  const conversionMarkup = isUsdBasis
    ? baseBdt.mul(d(config.conversionMarkupPct)).div(HUNDRED)
    : ZERO;

  const feeAmt = baseBdt
    .mul(d(config.percentageFeePct))
    .div(HUNDRED)
    .plus(d(config.fixedFeeBdt));

  const taxRes = resolveTaxOnAmount(baseBdt, config.taxPct, config.taxTreatment);
  const warnings: string[] = [];
  let hasUnverifiedTax = taxRes.isUnverified;

  if (txHasUnverified(config.taxTreatment)) {
    warnings.push('Custom method tax treatment is marked Unverified — not assumed.');
  }

  const breakdown: CalculationLineItem[] = [
    {
      id: 'custom-base',
      label: isUsdBasis ? 'Base BDT Equivalent' : 'Merchant BDT Amount',
      amountBdt: roundMoney(baseBdt),
      formulaNote: isUsdBasis
        ? `$${roundMoney(d(config.merchantUsdAmount)).toFixed(2)} × ৳${roundMoney(d(config.exchangeRateBdt)).toFixed(2)}`
        : 'Direct BDT input',
      group: 'base',
      isEstimate: mode === 'estimated',
    },
  ];

  if (conversionMarkup.gt(0)) {
    breakdown.push({
      id: 'custom-markup',
      label: `Conversion Markup (${config.conversionMarkupPct}%)`,
      amountBdt: roundMoney(conversionMarkup),
      formulaNote: `${config.conversionMarkupPct}% on base BDT`,
      group: 'conversion',
      isEstimate: mode === 'estimated',
    });
  }

  if (feeAmt.gt(0)) {
    breakdown.push({
      id: 'custom-fee',
      label: 'Channel Fee',
      amountBdt: roundMoney(feeAmt),
      formulaNote: `${config.percentageFeePct}% + ৳${roundMoney(d(config.fixedFeeBdt)).toFixed(2)}`,
      group: 'other',
      isEstimate: mode === 'estimated',
    });
  }

  if (taxRes.added.gt(0)) {
    breakdown.push({
      id: 'custom-tax',
      label: `Applicable Tax (${config.taxPct}%)`,
      amountBdt: roundMoney(taxRes.added),
      formulaNote: `${config.taxPct}% on base BDT`,
      group: 'tax',
      isEstimate: mode === 'estimated',
    });
  }

  const subtotalBeforeExtra = baseBdt.plus(conversionMarkup).plus(feeAmt).plus(taxRes.added);
  const extras = computeExtraFeesAndTaxes(extraFees, extraTaxes, {
    productPriceBdt: baseBdt,
    merchantUsdBdt: baseBdt,
    paymentProcessingFeeBdt: feeAmt,
    currencyMarkupBdt: conversionMarkup,
    cardFeeBdt: feeAmt,
    subtotalBeforeTaxBdt: subtotalBeforeExtra,
    hasAuthoritativeTotal: false,
  });

  if (extras.hasUnverifiedTax) hasUnverifiedTax = true;
  warnings.push(...extras.warnings);
  breakdown.push(...extras.lineItems);

  const totalTax = taxRes.added
    .plus(extras.supplierTaxAdded)
    .plus(extras.bankTaxAdded)
    .plus(extras.providerTaxAdded);

  const totalCost = subtotalBeforeExtra
    .plus(extras.extraFeesTotal)
    .plus(extras.supplierTaxAdded)
    .plus(extras.bankTaxAdded)
    .plus(extras.providerTaxAdded);

  return {
    paymentMethod: 'custom',
    mode,
    merchantUsdAmount: merchantUsd ? roundMoney(merchantUsd) : null,
    usdtRequired: null,
    effectiveConversionFactor: null,
    baseCostBdt: roundMoney(baseBdt),
    conversionChargesBdt: roundMoney(conversionMarkup),
    cashOutChargesBdt: 0,
    sendMoneyFeeBdt: 0,
    bankChargesBdt: 0,
    cardFeesBdt: 0,
    supplierTaxBdt: roundMoney(extras.supplierTaxAdded),
    bankTaxBdt: roundMoney(extras.bankTaxAdded),
    providerTaxBdt: roundMoney(taxRes.added.plus(extras.providerTaxAdded)),
    totalTaxBdt: roundMoney(totalTax),
    includedTaxInformationalBdt: roundMoney(
      taxRes.includedInfo.plus(extras.includedTaxInfo)
    ),
    otherChargesBdt: roundMoney(feeAmt.plus(extras.extraFeesTotal)),
    totalBeforeBkashFeesBdt: null,
    totalWithCashOutBeforeSendMoneyBdt: null,
    effectiveRateBeforeBkash: null,
    totalAcquisitionCostBdt: roundMoney(totalCost),
    effectiveBdtPerUsd:
      merchantUsd && merchantUsd.gt(0)
        ? roundMoney(totalCost.div(merchantUsd))
        : null,
    costBasis: mode === 'estimated' ? 'estimated' : extras.hasEstimateItem ? 'mixed' : 'actual',
    hasUnverifiedTax,
    warnings,
    breakdown,
  };
}

function txHasUnverified(inclusion: TaxInclusion): boolean {
  return inclusion === 'unknown_needs_verification';
}

export function calculateUniversalCost(
  input: UniversalCalculatorInput
): UniversalCalculationResult {
  switch (input.paymentMethod) {
    case 'redotpay':
      return calculateRedotPay(
        input.redotpay,
        input.mode,
        input.extraTaxes,
        input.extraFees
      );
    case 'bank_card_bdt':
      return calculateBankCardBdt(
        input.bankCardBdt,
        input.mode,
        input.extraTaxes,
        input.extraFees
      );
    case 'bank_card_usd':
      return calculateBankCardUsd(
        input.bankCardUsd,
        input.mode,
        input.extraTaxes,
        input.extraFees
      );
    case 'google_play_bdt':
      return calculateStoreLocalBdt(
        'google_play_bdt',
        input.googlePlayBdt,
        input.mode,
        input.extraTaxes,
        input.extraFees
      );
    case 'apple_app_store_bdt':
      return calculateStoreLocalBdt(
        'apple_app_store_bdt',
        input.appleAppStoreBdt,
        input.mode,
        input.extraTaxes,
        input.extraFees
      );
    case 'custom':
      return calculateCustomMethod(
        input.custom,
        input.mode,
        input.extraTaxes,
        input.extraFees
      );
  }
}

/**
 * Computes exact channel acquisition cost in BDT for a USD-denominated amount.
 */
export function getChannelCostForUsdAmount(
  usdAmount: number,
  methodId: PaymentMethodId,
  calculator: UniversalCalculatorInput,
  settings: GlobalSettings
): { totalCostBdt: number; effectiveRate: number; isEstimate: boolean } {
  const usd = d(usdAmount);
  if (methodId === 'redotpay') {
    const useActualFactor =
      calculator.redotpay.inputMode !== 'by_bdt' &&
      calculator.mode === 'actual' &&
      calculator.redotpay.merchantUsdAmount > 0 &&
      calculator.redotpay.actualUsdtDeducted > 0;
    const factor = useActualFactor
      ? d(calculator.redotpay.actualUsdtDeducted).div(
          d(calculator.redotpay.merchantUsdAmount)
        )
      : HUNDRED.plus(d(calculator.redotpay.redotPayConversionFeePct)).div(
          HUNDRED
        );
    const res = calculateRedotPay(
      {
        ...calculator.redotpay,
        inputMode: 'by_usd',
        merchantUsdAmount: usdAmount,
        actualUsdtDeducted: roundMoney(usd.mul(factor), 4),
      },
      useActualFactor ? 'actual' : 'estimated',
      calculator.extraTaxes,
      calculator.extraFees
    );
    return {
      totalCostBdt: res.totalAcquisitionCostBdt,
      effectiveRate: res.effectiveBdtPerUsd ?? settings.usdtBuyRateBdt,
      isEstimate: res.costBasis !== 'actual',
    };
  }
  if (methodId === 'bank_card_usd') {
    const res = calculateBankCardUsd(
      { ...calculator.bankCardUsd, merchantUsdAmount: usdAmount },
      calculator.mode,
      calculator.extraTaxes,
      calculator.extraFees
    );
    return {
      totalCostBdt: res.totalAcquisitionCostBdt,
      effectiveRate:
        res.effectiveBdtPerUsd ??
        calculator.bankCardUsd.bankAppliedExchangeRateBdt,
      isEstimate: res.costBasis !== 'actual',
    };
  }
  if (methodId === 'custom' && calculator.custom.amountBasis === 'usd') {
    const res = calculateCustomMethod(
      { ...calculator.custom, merchantUsdAmount: usdAmount },
      calculator.mode,
      calculator.extraTaxes,
      calculator.extraFees
    );
    return {
      totalCostBdt: res.totalAcquisitionCostBdt,
      effectiveRate: res.effectiveBdtPerUsd ?? calculator.custom.exchangeRateBdt,
      isEstimate: res.costBasis !== 'actual',
    };
  }
  const fallbackTotal = roundMoney(usd.mul(d(settings.usdBuyRateBdt)));
  return {
    totalCostBdt: fallbackTotal,
    effectiveRate: settings.usdBuyRateBdt,
    isEstimate: true,
  };
}

export function calculateProductPricing(
  product: ProductRecord,
  calculator: UniversalCalculatorInput,
  settings: GlobalSettings
): ProductPricingResult {
  const warnings: string[] = [];
  let basePurchaseCost: Decimal;
  let effectiveUsdRateUsed: number | null = null;
  let isActualCost = product.costMode === 'actual';

  if (
    product.costMode === 'actual' &&
    product.actualTotalCostOverrideBdt !== null &&
    product.actualTotalCostOverrideBdt > 0
  ) {
    basePurchaseCost = d(product.actualTotalCostOverrideBdt);
    effectiveUsdRateUsed =
      product.priceBasis === 'USD' && product.priceUsd > 0
        ? roundMoney(basePurchaseCost.div(d(product.priceUsd)))
        : null;
  } else if (product.priceBasis === 'BDT') {
    basePurchaseCost = d(product.priceBdt);
    isActualCost = product.costMode === 'actual';
  } else {
    const channelCost = getChannelCostForUsdAmount(
      product.priceUsd,
      product.paymentMethod,
      calculator,
      settings
    );
    effectiveUsdRateUsed = channelCost.effectiveRate;
    basePurchaseCost = d(channelCost.totalCostBdt);
    if (channelCost.isEstimate) isActualCost = false;
  }

  const supplierCharges = d(product.supplierChargesBdt);
  const paymentFees = d(product.extraPaymentFeesBdt);

  const taxRate = d(product.supplierTaxPct);
  let supplierTax = ZERO;
  let supplierTaxInfo = ZERO;

  if (taxRate.gt(0)) {
    if (product.supplierTaxIncluded) {
      supplierTaxInfo = basePurchaseCost
        .mul(taxRate)
        .div(HUNDRED.plus(taxRate));
    } else {
      supplierTax = basePurchaseCost.mul(taxRate).div(HUNDRED);
    }
  }

  const totalAcquisitionCost = basePurchaseCost
    .plus(supplierCharges)
    .plus(paymentFees)
    .plus(supplierTax);

  const custVatRate = d(product.customerVatPct);
  let targetProfit = ZERO;
  let sellingPriceBeforeVat = ZERO;
  let sellingVat = ZERO;
  let recommendedSellingPrice = ZERO;

  if (product.profitType === 'custom_selling_price') {
    const customPrice = d(product.customSellingPriceBdt);
    if (product.vatIncludedInSellingPrice) {
      recommendedSellingPrice = customPrice;
      sellingVat = custVatRate.gt(0)
        ? customPrice.mul(custVatRate).div(HUNDRED.plus(custVatRate))
        : ZERO;
      sellingPriceBeforeVat = customPrice.minus(sellingVat);
    } else {
      sellingPriceBeforeVat = customPrice;
      sellingVat = custVatRate.gt(0)
        ? customPrice.mul(custVatRate).div(HUNDRED)
        : ZERO;
      recommendedSellingPrice = customPrice.plus(sellingVat);
    }
    targetProfit = sellingPriceBeforeVat.minus(totalAcquisitionCost);
  } else {
    if (product.profitType === 'fixed_bdt') {
      targetProfit = d(product.fixedProfitBdt);
    } else if (product.profitType === 'percentage') {
      targetProfit = totalAcquisitionCost.mul(d(product.profitPct)).div(HUNDRED);
    } else {
      // minimum_profit_target
      const pctProfit = totalAcquisitionCost.mul(d(product.profitPct)).div(HUNDRED);
      targetProfit = Decimal.max(pctProfit, d(product.minimumProfitBdt));
    }

    if (product.vatIncludedInSellingPrice) {
      // Customer price includes VAT: do NOT add VAT on top!
      // Extract the VAT portion inside the VAT-inclusive selling price.
      recommendedSellingPrice = totalAcquisitionCost.plus(targetProfit);
      sellingVat = custVatRate.gt(0)
        ? recommendedSellingPrice.mul(custVatRate).div(HUNDRED.plus(custVatRate))
        : ZERO;
      sellingPriceBeforeVat = recommendedSellingPrice.minus(sellingVat);
    } else {
      sellingPriceBeforeVat = totalAcquisitionCost.plus(targetProfit);
      sellingVat = custVatRate.gt(0)
        ? sellingPriceBeforeVat.mul(custVatRate).div(HUNDRED)
        : ZERO;
      recommendedSellingPrice = sellingPriceBeforeVat.plus(sellingVat);
    }
  }

  const roundedSellingPrice = roundToStep(
    recommendedSellingPrice,
    product.roundingRule,
    product.customRoundingStep
  );

  // Reconcile final metrics from roundedSellingPrice (gross customer price) so every number adds up cleanly
  const finalSellingVat = custVatRate.gt(0)
    ? roundedSellingPrice.mul(custVatRate).div(HUNDRED.plus(custVatRate))
    : ZERO;

  const finalNetRevenueExclVat = roundedSellingPrice.minus(finalSellingVat);
  const grossProfit = roundedSellingPrice.minus(totalAcquisitionCost);
  const netProfit = finalNetRevenueExclVat.minus(totalAcquisitionCost);

  const profitMarginPct = finalNetRevenueExclVat.gt(0)
    ? netProfit.div(finalNetRevenueExclVat).mul(HUNDRED)
    : ZERO;
  const markupPct = totalAcquisitionCost.gt(0)
    ? netProfit.div(totalAcquisitionCost).mul(HUNDRED)
    : ZERO;

  if (netProfit.lt(0)) {
    warnings.push('Net profit is negative at the current selling price and VAT settings.');
  }

  return {
    basePurchaseCostBdt: roundMoney(basePurchaseCost),
    effectiveUsdRateUsed,
    supplierChargesBdt: roundMoney(supplierCharges),
    paymentFeesBdt: roundMoney(paymentFees),
    supplierTaxBdt: roundMoney(supplierTax),
    supplierTaxInformationalBdt: roundMoney(supplierTaxInfo),
    totalAcquisitionCostBdt: roundMoney(totalAcquisitionCost),
    targetProfitBdt: roundMoney(targetProfit),
    sellingPriceBeforeVatBdt: roundMoney(sellingPriceBeforeVat),
    sellingVatBdt: roundMoney(sellingVat),
    recommendedSellingPriceBdt: roundMoney(recommendedSellingPrice),
    roundedSellingPriceBdt: roundMoney(roundedSellingPrice),
    finalNetRevenueExclVatBdt: roundMoney(finalNetRevenueExclVat),
    finalSellingVatBdt: roundMoney(finalSellingVat),
    grossProfitBdt: roundMoney(grossProfit),
    netProfitBdt: roundMoney(netProfit),
    profitMarginPct: roundMoney(profitMarginPct),
    markupPct: roundMoney(markupPct),
    isActualCost,
    warnings,
  };
}

export function comparePaymentMethods(
  usdPurchaseAmount: number,
  calculator: UniversalCalculatorInput,
  localBdtQuotes: {
    bankCardBdtDisplayed?: number | null;
    googlePlayBdtDisplayed?: number | null;
    appleAppStoreBdtDisplayed?: number | null;
  } = {}
): ComparisonRow[] {
  const usd = d(usdPurchaseAmount);
  if (usd.lte(0)) return [];

  const rows: Omit<
    ComparisonRow,
    'isLowest' | 'isHighest' | 'differenceFromLowestBdt' | 'savingsVsHighestPct'
  >[] = [];

  // 1. RedotPay (estimated using current conversion factor or actual ratio if matching)
  const redotFactor =
    calculator.mode === 'actual' &&
    calculator.redotpay.merchantUsdAmount > 0 &&
    calculator.redotpay.actualUsdtDeducted > 0
      ? d(calculator.redotpay.actualUsdtDeducted).div(
          d(calculator.redotpay.merchantUsdAmount)
        )
      : HUNDRED.plus(d(calculator.redotpay.redotPayConversionFeePct)).div(HUNDRED);

  const redotRes = calculateRedotPay(
    {
      ...calculator.redotpay,
      inputMode: 'by_usd',
      merchantUsdAmount: usd.toNumber(),
      actualUsdtDeducted: roundMoney(usd.mul(redotFactor), 4),
    },
    calculator.mode,
    calculator.extraTaxes,
    calculator.extraFees
  );
  rows.push({
    paymentMethod: 'redotpay',
    label: PAYMENT_METHOD_SHORT_LABELS.redotpay,
    comparable: true,
    totalCostBdt: redotRes.totalAcquisitionCostBdt,
    effectiveUsdRate: redotRes.effectiveBdtPerUsd,
    totalChargesAndTaxBdt: roundMoney(
      d(redotRes.totalAcquisitionCostBdt).minus(d(redotRes.baseCostBdt))
    ),
    costBasis: redotRes.costBasis,
  });

  // 2. Bank Card USD Billing
  const usdCardRes = calculateBankCardUsd(
    {
      ...calculator.bankCardUsd,
      merchantUsdAmount: usd.toNumber(),
    },
    'estimated',
    calculator.extraTaxes,
    calculator.extraFees
  );
  rows.push({
    paymentMethod: 'bank_card_usd',
    label: PAYMENT_METHOD_SHORT_LABELS.bank_card_usd,
    comparable: true,
    totalCostBdt: usdCardRes.totalAcquisitionCostBdt,
    effectiveUsdRate: usdCardRes.effectiveBdtPerUsd,
    totalChargesAndTaxBdt: roundMoney(
      d(usdCardRes.totalAcquisitionCostBdt).minus(d(usdCardRes.baseCostBdt))
    ),
    costBasis: 'estimated',
  });

  // 3. Bank Card BDT Billing (only comparable if user provided a matching local BDT quote)
  const bdtCardQuote = localBdtQuotes.bankCardBdtDisplayed;
  if (bdtCardQuote !== null && bdtCardQuote !== undefined && bdtCardQuote > 0) {
    const bdtCardRes = calculateBankCardBdt(
      {
        ...calculator.bankCardBdt,
        displayedBdtPrice: bdtCardQuote,
        finalCheckoutAmountBdt: null,
        referenceUsdAmount: usd.toNumber(),
      },
      'estimated',
      calculator.extraTaxes,
      calculator.extraFees
    );
    rows.push({
      paymentMethod: 'bank_card_bdt',
      label: PAYMENT_METHOD_SHORT_LABELS.bank_card_bdt,
      comparable: true,
      totalCostBdt: bdtCardRes.totalAcquisitionCostBdt,
      effectiveUsdRate: bdtCardRes.effectiveBdtPerUsd,
      totalChargesAndTaxBdt: roundMoney(
        d(bdtCardRes.totalAcquisitionCostBdt).minus(d(bdtCardQuote))
      ),
      costBasis: 'estimated',
    });
  } else {
    rows.push({
      paymentMethod: 'bank_card_bdt',
      label: PAYMENT_METHOD_SHORT_LABELS.bank_card_bdt,
      comparable: false,
      incomparableReason: 'Enter a matching BDT checkout quote above to compare',
      totalCostBdt: null,
      effectiveUsdRate: null,
      totalChargesAndTaxBdt: null,
      costBasis: 'estimated',
    });
  }

  // 4. Google Play BDT
  const gpQuote = localBdtQuotes.googlePlayBdtDisplayed;
  if (gpQuote !== null && gpQuote !== undefined && gpQuote > 0) {
    const gpRes = calculateStoreLocalBdt(
      'google_play_bdt',
      {
        ...calculator.googlePlayBdt,
        displayedBdtPrice: gpQuote,
        finalCheckoutAmountBdt: null,
        referenceUsdAmount: usd.toNumber(),
      },
      'estimated',
      calculator.extraTaxes,
      calculator.extraFees
    );
    rows.push({
      paymentMethod: 'google_play_bdt',
      label: PAYMENT_METHOD_SHORT_LABELS.google_play_bdt,
      comparable: true,
      totalCostBdt: gpRes.totalAcquisitionCostBdt,
      effectiveUsdRate: gpRes.effectiveBdtPerUsd,
      totalChargesAndTaxBdt: roundMoney(
        d(gpRes.totalAcquisitionCostBdt).minus(d(gpQuote))
      ),
      costBasis: 'estimated',
    });
  } else {
    rows.push({
      paymentMethod: 'google_play_bdt',
      label: PAYMENT_METHOD_SHORT_LABELS.google_play_bdt,
      comparable: false,
      incomparableReason: 'Enter a localized Google Play BDT price to compare',
      totalCostBdt: null,
      effectiveUsdRate: null,
      totalChargesAndTaxBdt: null,
      costBasis: 'estimated',
    });
  }

  // 5. Apple App Store BDT
  const appleQuote = localBdtQuotes.appleAppStoreBdtDisplayed;
  if (appleQuote !== null && appleQuote !== undefined && appleQuote > 0) {
    const appleRes = calculateStoreLocalBdt(
      'apple_app_store_bdt',
      {
        ...calculator.appleAppStoreBdt,
        displayedBdtPrice: appleQuote,
        finalCheckoutAmountBdt: null,
        referenceUsdAmount: usd.toNumber(),
      },
      'estimated',
      calculator.extraTaxes,
      calculator.extraFees
    );
    rows.push({
      paymentMethod: 'apple_app_store_bdt',
      label: PAYMENT_METHOD_SHORT_LABELS.apple_app_store_bdt,
      comparable: true,
      totalCostBdt: appleRes.totalAcquisitionCostBdt,
      effectiveUsdRate: appleRes.effectiveBdtPerUsd,
      totalChargesAndTaxBdt: roundMoney(
        d(appleRes.totalAcquisitionCostBdt).minus(d(appleQuote))
      ),
      costBasis: 'estimated',
    });
  } else {
    rows.push({
      paymentMethod: 'apple_app_store_bdt',
      label: PAYMENT_METHOD_SHORT_LABELS.apple_app_store_bdt,
      comparable: false,
      incomparableReason: 'Enter a localized App Store BDT price to compare',
      totalCostBdt: null,
      effectiveUsdRate: null,
      totalChargesAndTaxBdt: null,
      costBasis: 'estimated',
    });
  }

  // 6. Custom Method (if USD basis)
  if (calculator.custom.amountBasis === 'usd') {
    const customRes = calculateCustomMethod(
      {
        ...calculator.custom,
        merchantUsdAmount: usd.toNumber(),
      },
      'estimated',
      calculator.extraTaxes,
      calculator.extraFees
    );
    rows.push({
      paymentMethod: 'custom',
      label: calculator.custom.methodLabel || PAYMENT_METHOD_SHORT_LABELS.custom,
      comparable: true,
      totalCostBdt: customRes.totalAcquisitionCostBdt,
      effectiveUsdRate: customRes.effectiveBdtPerUsd,
      totalChargesAndTaxBdt: roundMoney(
        d(customRes.totalAcquisitionCostBdt).minus(d(customRes.baseCostBdt))
      ),
      costBasis: 'estimated',
    });
  }

  const comparableCosts = rows
    .filter((r) => r.comparable && r.totalCostBdt !== null)
    .map((r) => r.totalCostBdt as number);

  const minCost = comparableCosts.length > 0 ? Math.min(...comparableCosts) : null;
  const maxCost = comparableCosts.length > 0 ? Math.max(...comparableCosts) : null;

  return rows.map((row) => {
    if (!row.comparable || row.totalCostBdt === null || minCost === null || maxCost === null) {
      return {
        ...row,
        isLowest: false,
        isHighest: false,
        differenceFromLowestBdt: null,
        savingsVsHighestPct: null,
      };
    }

    const diffFromLowest = roundMoney(d(row.totalCostBdt).minus(d(minCost)));
    const savingsPct =
      maxCost > 0
        ? roundMoney(d(maxCost).minus(d(row.totalCostBdt)).div(d(maxCost)).mul(HUNDRED))
        : 0;

    return {
      ...row,
      isLowest: comparableCosts.length > 1 && row.totalCostBdt === minCost,
      isHighest: comparableCosts.length > 1 && row.totalCostBdt === maxCost && minCost !== maxCost,
      differenceFromLowestBdt: diffFromLowest,
      savingsVsHighestPct: savingsPct,
    };
  });
}

export interface DashboardSummary {
  totalExpenditureBdt: number;
  totalChargesBdt: number;
  totalTaxPaidBdt: number;
  averageEffectiveUsdRate: number | null;
  totalExpectedProfitBdt: number;
  byMethodSeries: { name: string; totalBdt: number; count: number }[];
  monthlySeries: { month: string; expenditureBdt: number; chargesBdt: number }[];
}

export function computeDashboardSummary(
  transactions: TransactionRecord[],
  products: ProductRecord[],
  calculator: UniversalCalculatorInput,
  settings: GlobalSettings
): DashboardSummary {
  let totalExp = ZERO;
  let totalCharges = ZERO;
  let totalTax = ZERO;
  let totalUsdForAvg = ZERO;
  let totalBdtForAvg = ZERO;

  const byMethodMap = new Map<PaymentMethodId, { total: Decimal; count: number }>();
  const byMonthMap = new Map<string, { exp: Decimal; charges: Decimal }>();

  for (const tx of transactions) {
    const cost = d(tx.totalCostBdt);
    const tax = d(tx.taxBdt);
    const charges = d(tx.otherChargesBdt);

    totalExp = totalExp.plus(cost);
    totalTax = totalTax.plus(tax);
    totalCharges = totalCharges.plus(charges);

    if (tx.usdAmount && tx.usdAmount > 0) {
      totalUsdForAvg = totalUsdForAvg.plus(d(tx.usdAmount));
      totalBdtForAvg = totalBdtForAvg.plus(cost);
    }

    const mEntry = byMethodMap.get(tx.paymentMethod) ?? { total: ZERO, count: 0 };
    mEntry.total = mEntry.total.plus(cost);
    mEntry.count += 1;
    byMethodMap.set(tx.paymentMethod, mEntry);

    const monthKey = tx.date ? tx.date.slice(0, 7) : 'Unknown';
    const moEntry = byMonthMap.get(monthKey) ?? { exp: ZERO, charges: ZERO };
    moEntry.exp = moEntry.exp.plus(cost);
    moEntry.charges = moEntry.charges.plus(charges).plus(tax);
    byMonthMap.set(monthKey, moEntry);
  }

  let totalExpectedProfit = ZERO;
  for (const prod of products) {
    const pricing = calculateProductPricing(prod, calculator, settings);
    totalExpectedProfit = totalExpectedProfit.plus(d(pricing.netProfitBdt));
  }

  const byMethodSeries = Array.from(byMethodMap.entries()).map(([method, val]) => ({
    name: PAYMENT_METHOD_SHORT_LABELS[method],
    totalBdt: roundMoney(val.total),
    count: val.count,
  }));

  const monthlySeries = Array.from(byMonthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, val]) => ({
      month,
      expenditureBdt: roundMoney(val.exp),
      chargesBdt: roundMoney(val.charges),
    }));

  return {
    totalExpenditureBdt: roundMoney(totalExp),
    totalChargesBdt: roundMoney(totalCharges),
    totalTaxPaidBdt: roundMoney(totalTax),
    averageEffectiveUsdRate: totalUsdForAvg.gt(0)
      ? roundMoney(totalBdtForAvg.div(totalUsdForAvg))
      : null,
    totalExpectedProfitBdt: roundMoney(totalExpectedProfit),
    byMethodSeries,
    monthlySeries,
  };
}
