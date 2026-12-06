import { describe, expect, it } from 'vitest';
import {
  calculateBankCardBdt,
  calculateBankCardUsd,
  calculateProductPricing,
  calculateRedotPay,
  calculateStoreLocalBdt,
  comparePaymentMethods,
} from '../calculations';
import {
  DEFAULT_CALCULATOR_INPUT,
  DEFAULT_PRODUCTS,
  DEFAULT_SETTINGS,
} from '../defaults';
import type { ProductRecord, TaxItem } from '../types';

describe('RateDesk Financial Engine', () => {
  it('1. verifies exact RedotPay actual transaction example ($20, 20.20 USDT, ৳128, 1.85% cash-out)', () => {
    const result = calculateRedotPay(DEFAULT_CALCULATOR_INPUT.redotpay, 'actual');

    expect(result.merchantUsdAmount).toBe(20);
    expect(result.usdtRequired).toBe(20.2);
    expect(result.effectiveConversionFactor).toBe(1.01);
    expect(result.totalBeforeBkashFeesBdt).toBe(2585.6);
    expect(result.effectiveRateBeforeBkash).toBe(129.28);
    expect(result.cashOutChargesBdt).toBe(47.83);
    expect(result.totalWithCashOutBeforeSendMoneyBdt).toBe(2633.43);
    expect(result.totalAcquisitionCostBdt).toBe(2633.43);
    expect(result.effectiveBdtPerUsd).toBe(131.67);
  });

  it('2. adds Send Money ৳10 only when enabled and updates cash-out/effective rate cleanly', () => {
    const result = calculateRedotPay(
      { ...DEFAULT_CALCULATOR_INPUT.redotpay, applySendMoneyFee: true },
      'actual'
    );
    expect(result.sendMoneyFeeBdt).toBe(10);
    expect(result.totalAcquisitionCostBdt).toBe(2643.43);
    expect(result.effectiveBdtPerUsd).toBe(132.17);
  });

  it('3. updates RedotPay final cost dynamically when USDT rate, cash-out %, or conversion factor changes', () => {
    const higherUsdtRate = calculateRedotPay(
      { ...DEFAULT_CALCULATOR_INPUT.redotpay, usdtBuyRateBdt: 132 },
      'actual'
    );
    expect(higherUsdtRate.totalBeforeBkashFeesBdt).toBe(2666.4);
    expect(higherUsdtRate.totalAcquisitionCostBdt).toBe(2715.73);

    const higherCashOut = calculateRedotPay(
      { ...DEFAULT_CALCULATOR_INPUT.redotpay, bkashCashOutPct: 2.0 },
      'actual'
    );
    expect(higherCashOut.cashOutChargesBdt).toBe(51.71);
    expect(higherCashOut.totalAcquisitionCostBdt).toBe(2637.31);

    const estimatedHigherFactor = calculateRedotPay(
      { ...DEFAULT_CALCULATOR_INPUT.redotpay, redotPayConversionFeePct: 2.5 },
      'estimated'
    );
    expect(estimatedHigherFactor.usdtRequired).toBe(20.5);
    expect(estimatedHigherFactor.effectiveConversionFactor).toBe(1.025);
    expect(estimatedHigherFactor.totalBeforeBkashFeesBdt).toBe(2624);
  });

  it('4. BDT checkout does not trigger USD conversion or double-count authoritative final amount', () => {
    const result = calculateBankCardBdt(
      {
        ...DEFAULT_CALCULATOR_INPUT.bankCardBdt,
        displayedBdtPrice: 2550,
        finalCheckoutAmountBdt: 2600,
        useFinalCheckoutAsAuthoritative: true,
        vatPct: 15,
        vatTreatment: 'added_at_checkout',
        bankProcessingChargeBdt: 50,
        bankProcessingAlreadyIncluded: true,
        referenceUsdAmount: null,
      },
      'actual'
    );

    expect(result.baseCostBdt).toBe(2600);
    expect(result.conversionChargesBdt).toBe(0);
    expect(result.totalTaxBdt).toBe(0);
    expect(result.bankChargesBdt).toBe(0);
    expect(result.totalAcquisitionCostBdt).toBe(2600);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('5. Google Play / Apple App Store BDT billing never converts to USD or assumes extra 15% VAT', () => {
    const gp = calculateStoreLocalBdt(
      'google_play_bdt',
      {
        displayedBdtPrice: 2500,
        finalCheckoutAmountBdt: null,
        useFinalCheckoutAsAuthoritative: true,
        separatelyDisplayedTaxBdt: 326.09,
        taxInclusion: 'included_in_displayed_price',
        additionalPaymentFeePct: 0,
        additionalPaymentFeeFixedBdt: 0,
        feeAlreadyIncluded: true,
        referenceUsdAmount: null,
      },
      'actual'
    );

    expect(gp.totalAcquisitionCostBdt).toBe(2500);
    expect(gp.totalTaxBdt).toBe(0);
    expect(gp.conversionChargesBdt).toBe(0);
  });

  it('6. Bank Card USD billing computes markup, VAT on markup, and never silently assumes 15% tx VAT when unverified', () => {
    const usdCard = calculateBankCardUsd(
      {
        merchantUsdAmount: 20,
        bankAppliedExchangeRateBdt: 124,
        fxMarkupPct: 3,
        vatOnMarkupPct: 15,
        vatOnMarkupEnabled: true,
        transactionTaxPct: 15,
        transactionTaxTreatment: 'unknown_needs_verification',
        cardProcessingFeePct: 0,
        cardProcessingFeeFixedBdt: 0,
        otherChargesBdt: 0,
      },
      'estimated'
    );

    // Base: 20 * 124 = 2480
    // Markup 3%: 74.40
    // VAT on markup 15%: 11.16
    // Unverified tx tax: 0 added!
    expect(usdCard.baseCostBdt).toBe(2480);
    expect(usdCard.conversionChargesBdt).toBe(74.4);
    expect(usdCard.bankTaxBdt).toBe(11.16);
    expect(usdCard.totalAcquisitionCostBdt).toBe(2565.56);
    expect(usdCard.hasUnverifiedTax).toBe(true);
    expect(usdCard.effectiveBdtPerUsd).toBe(128.28);
  });

  it('7. Universal Tax Engine extracts included VAT accurately without double-counting', () => {
    const includedVat: TaxItem = {
      id: 't1',
      name: 'Merchant VAT',
      mode: 'percentage',
      percentage: 15,
      fixedAmountBdt: 0,
      base: 'product_price',
      inclusion: 'included_in_displayed_price',
      category: 'supplier_tax',
      enabled: true,
    };

    const res = calculateStoreLocalBdt(
      'google_play_bdt',
      {
        displayedBdtPrice: 1150,
        finalCheckoutAmountBdt: null,
        useFinalCheckoutAsAuthoritative: false,
        separatelyDisplayedTaxBdt: 0,
        taxInclusion: 'not_applicable',
        additionalPaymentFeePct: 0,
        additionalPaymentFeeFixedBdt: 0,
        feeAlreadyIncluded: true,
        referenceUsdAmount: null,
      },
      'actual',
      [includedVat]
    );

    expect(res.totalAcquisitionCostBdt).toBe(1150);
    expect(res.totalTaxBdt).toBe(0);
    expect(res.includedTaxInformationalBdt).toBe(150);
  });

  it('8. Product pricing handles VAT-exclusive vs VAT-inclusive without double-counting and separates markup vs margin', () => {
    const baseProduct: ProductRecord = {
      ...DEFAULT_PRODUCTS[0],
      priceBasis: 'BDT',
      priceBdt: 1000,
      supplierChargesBdt: 0,
      extraPaymentFeesBdt: 0,
      supplierTaxPct: 0,
      profitType: 'fixed_bdt',
      fixedProfitBdt: 250,
      customerVatPct: 15,
      vatIncludedInSellingPrice: false,
      roundingRule: 'none',
    };

    // VAT-exclusive: Cost 1000 + Profit 250 = 1250 before VAT; + 15% VAT (187.50) = 1437.50
    const exclusiveRes = calculateProductPricing(
      baseProduct,
      DEFAULT_CALCULATOR_INPUT,
      DEFAULT_SETTINGS
    );
    expect(exclusiveRes.totalAcquisitionCostBdt).toBe(1000);
    expect(exclusiveRes.sellingPriceBeforeVatBdt).toBe(1250);
    expect(exclusiveRes.sellingVatBdt).toBe(187.5);
    expect(exclusiveRes.recommendedSellingPriceBdt).toBe(1437.5);
    expect(exclusiveRes.netProfitBdt).toBe(250);
    // Markup = 250 / 1000 = 25%; Profit margin = 250 / 1250 = 20%
    expect(exclusiveRes.markupPct).toBe(25);
    expect(exclusiveRes.profitMarginPct).toBe(20);

    // VAT-inclusive custom price 1150 -> VAT portion = 1150 * 15 / 115 = 150
    // Net revenue ex-VAT = 1000; Net profit = 0; Gross profit (before VAT) = 150
    const inclusiveCustom = calculateProductPricing(
      {
        ...baseProduct,
        profitType: 'custom_selling_price',
        customSellingPriceBdt: 1150,
        vatIncludedInSellingPrice: true,
      },
      DEFAULT_CALCULATOR_INPUT,
      DEFAULT_SETTINGS
    );
    expect(inclusiveCustom.recommendedSellingPriceBdt).toBe(1150);
    expect(inclusiveCustom.sellingVatBdt).toBe(150);
    expect(inclusiveCustom.finalNetRevenueExclVatBdt).toBe(1000);
    expect(inclusiveCustom.netProfitBdt).toBe(0);
    expect(inclusiveCustom.grossProfitBdt).toBe(150);

    // VAT-inclusive target profit mode does NOT add 15% on top of VAT-inclusive price
    const inclusiveTarget = calculateProductPricing(
      {
        ...baseProduct,
        profitType: 'percentage',
        profitPct: 15,
        vatIncludedInSellingPrice: true,
      },
      DEFAULT_CALCULATOR_INPUT,
      DEFAULT_SETTINGS
    );
    // Cost 1000 + 15% (150) = 1150 customer price, VAT inside = 150
    expect(inclusiveTarget.recommendedSellingPriceBdt).toBe(1150);
    expect(inclusiveTarget.sellingVatBdt).toBe(150);
  });

  it('9. Payment method comparison identifies lowest and highest cost cleanly', () => {
    const rows = comparePaymentMethods(20, DEFAULT_CALCULATOR_INPUT, {
      bankCardBdtDisplayed: 2550,
      googlePlayBdtDisplayed: 2500,
    });

    const comparable = rows.filter((r) => r.comparable);
    expect(comparable.length).toBe(5);
    const lowest = comparable.find((r) => r.isLowest);
    const highest = comparable.find((r) => r.isHighest);
    expect(lowest).toBeDefined();
    expect(highest).toBeDefined();
    expect((lowest?.totalCostBdt ?? 0) <= (highest?.totalCostBdt ?? 0)).toBe(true);
  });

  it('10. Product pricing evaluates exact channel cost at product USD without scaling fixed fees', () => {
    const calcWithSendMoney = {
      ...DEFAULT_CALCULATOR_INPUT,
      redotpay: {
        ...DEFAULT_CALCULATOR_INPUT.redotpay,
        applySendMoneyFee: true,
      },
    };
    const chatgptPro: ProductRecord = {
      ...DEFAULT_PRODUCTS[2], // $200 ChatGPT Pro
      priceBasis: 'USD',
      priceUsd: 200,
      paymentMethod: 'redotpay',
      costMode: 'actual',
    };
    const pricing = calculateProductPricing(
      chatgptPro,
      calcWithSendMoney,
      DEFAULT_SETTINGS
    );
    // $200 * 1.01 = 202 USDT * 128 = 25856; 1.85% cashout = 478.336; + flat 10 Send Money = 26344.336 -> 26344.34
    expect(pricing.basePurchaseCostBdt).toBe(26344.34);
  });

  it('11. RedotPay Buy by BDT Amount computes 500/133 USDT plus cash-out, Send Money, and other charges', () => {
    // User wants to buy ৳500 of USDT at ৳133/USDT (0% RedotPay spread), plus 1.85% cash-out + ৳10 Send Money
    const directRes = calculateRedotPay(
      {
        ...DEFAULT_CALCULATOR_INPUT.redotpay,
        inputMode: 'by_bdt',
        bdtPurchaseAmount: 500,
        usdtBuyRateBdt: 133,
        redotPayConversionFeePct: 0,
        bkashCashOutPct: 1.85,
        applySendMoneyFee: true,
        bkashSendMoneyFeeBdt: 10,
      },
      'actual'
    );

    // 500 / 133 = 3.759398... -> 3.7594 USDT
    expect(directRes.usdtRequired).toBe(3.7594);
    expect(directRes.merchantUsdAmount).toBe(3.76);
    expect(directRes.totalBeforeBkashFeesBdt).toBe(500);
    // 1.85% of 500 = 9.25 + 10 Send Money = 519.25
    expect(directRes.cashOutChargesBdt).toBe(9.25);
    expect(directRes.sendMoneyFeeBdt).toBe(10);
    expect(directRes.totalAcquisitionCostBdt).toBe(519.25);
    // 519.25 / (500/133) = 138.1205 -> 138.12 per USD
    expect(directRes.effectiveBdtPerUsd).toBe(138.12);

    // With 1% RedotPay merchant conversion spread on top of the purchased USDT:
    const withSpread = calculateRedotPay(
      {
        ...DEFAULT_CALCULATOR_INPUT.redotpay,
        inputMode: 'by_bdt',
        bdtPurchaseAmount: 500,
        usdtBuyRateBdt: 133,
        redotPayConversionFeePct: 1,
        bkashCashOutPct: 1.85,
        applySendMoneyFee: true,
        bkashSendMoneyFeeBdt: 10,
      },
      'actual'
    );
    // 3.759398 / 1.01 = 3.722176... -> $3.72; 519.25 / 3.722176... = 139.5017 -> ৳139.50/USD
    expect(withSpread.merchantUsdAmount).toBe(3.72);
    expect(withSpread.effectiveBdtPerUsd).toBe(139.5);

    // Optional wallet budget deduction mode: ৳500 total budget including ৳10 Send Money & 1.85% cash-out
    const deducted = calculateRedotPay(
      {
        ...DEFAULT_CALCULATOR_INPUT.redotpay,
        inputMode: 'by_bdt',
        bdtPurchaseAmount: 500,
        deductChargesFromBdtBudget: true,
        usdtBuyRateBdt: 133,
        redotPayConversionFeePct: 0,
        bkashCashOutPct: 1.85,
        applySendMoneyFee: true,
        bkashSendMoneyFeeBdt: 10,
      },
      'actual'
    );
    expect(deducted.totalAcquisitionCostBdt).toBe(500);
    // Net USDT BDT = (500 - 10) / 1.0185 = 481.10; 481.10 / 133 = 3.6173 USDT
    expect(deducted.totalBeforeBkashFeesBdt).toBe(481.1);
    expect(deducted.usdtRequired).toBe(3.6173);
  });
});
