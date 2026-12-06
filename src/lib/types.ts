export type BaseCurrency = 'BDT';
export type TargetCurrency = 'USD';
export type OptionalCurrency = 'EUR' | 'GBP' | 'MYR' | 'INR' | 'AED' | 'SAR';
export type SupportedCurrency = TargetCurrency | OptionalCurrency;

export type PaymentMethodId =
  | 'redotpay'
  | 'bank_card_bdt'
  | 'bank_card_usd'
  | 'google_play_bdt'
  | 'apple_app_store_bdt'
  | 'custom';

export type TransactionMode = 'actual' | 'estimated';

export type TaxInclusion =
  | 'included_in_displayed_price'
  | 'added_at_checkout'
  | 'added_by_bank'
  | 'added_by_payment_provider'
  | 'not_applicable'
  | 'unknown_needs_verification';

export type TaxBase =
  | 'product_price'
  | 'payment_processing_fee'
  | 'currency_markup'
  | 'card_fee'
  | 'subtotal_before_tax';

export type TaxCategory = 'supplier_tax' | 'bank_tax' | 'provider_tax';

export interface TaxItem {
  id: string;
  name: string;
  mode: 'percentage' | 'fixed';
  percentage: number;
  fixedAmountBdt: number;
  base: TaxBase;
  inclusion: TaxInclusion;
  category: TaxCategory;
  enabled: boolean;
  isEstimate?: boolean;
}

export type FeeBase = 'base_bdt' | 'merchant_usd_bdt' | 'subtotal';

export interface FeeItem {
  id: string;
  name: string;
  mode: 'percentage' | 'fixed' | 'percentage_plus_fixed';
  percentage: number;
  fixedAmountBdt: number;
  base: FeeBase;
  includedInAuthoritativeTotal: boolean;
  enabled: boolean;
  isEstimate?: boolean;
}

export interface GlobalSettings {
  baseCurrency: BaseCurrency;
  targetCurrency: TargetCurrency;
  activeForeignCurrency: SupportedCurrency;
  usdBuyRateBdt: number;
  usdtBuyRateBdt: number;
  redotPayConversionFeePct: number;
  bkashCashOutPct: number;
  bkashSendMoneyFeeBdt: number;
  defaultBankTxFeeBdt: number;
  defaultCardTxFeePct: number;
  defaultTaxRatePct: number;
  defaultProfitTargetPct: number;
  optionalCurrencyRatesBdt: Record<OptionalCurrency, number>;
}

export type BkashCashOutBase = 'usdt_cost' | 'usdt_plus_send_money' | 'none';
export type RedotPayInputMode = 'by_usd' | 'by_bdt';

export interface RedotPayConfig {
  inputMode?: RedotPayInputMode;
  bdtPurchaseAmount?: number;
  deductChargesFromBdtBudget?: boolean;
  merchantUsdAmount: number;
  actualUsdtDeducted: number;
  usdtBuyRateBdt: number;
  redotPayConversionFeePct: number;
  bkashSendMoneyFeeBdt: number;
  applySendMoneyFee: boolean;
  bkashCashOutPct: number;
  bkashCashOutFixedBdt: number;
  bkashCashOutBase: BkashCashOutBase;
  additionalNetworkChargeBdt: number;
  otherFixedChargesBdt: number;
}

export interface BankCardBdtConfig {
  displayedBdtPrice: number;
  finalCheckoutAmountBdt: number | null;
  useFinalCheckoutAsAuthoritative: boolean;
  vatPct: number;
  vatTreatment: TaxInclusion;
  taxPct: number;
  taxTreatment: TaxInclusion;
  bankProcessingChargeBdt: number;
  bankProcessingAlreadyIncluded: boolean;
  cardTransactionFeePct: number;
  cardTransactionFeeFixedBdt: number;
  cardFeeAlreadyIncluded: boolean;
  otherFixedChargesBdt: number;
  otherChargesAlreadyIncluded: boolean;
  referenceUsdAmount: number | null;
}

export interface BankCardUsdConfig {
  merchantUsdAmount: number;
  bankAppliedExchangeRateBdt: number;
  fxMarkupPct: number;
  vatOnMarkupPct: number;
  vatOnMarkupEnabled: boolean;
  transactionTaxPct: number;
  transactionTaxTreatment: TaxInclusion;
  cardProcessingFeePct: number;
  cardProcessingFeeFixedBdt: number;
  otherChargesBdt: number;
}

export interface StoreLocalBdtConfig {
  displayedBdtPrice: number;
  finalCheckoutAmountBdt: number | null;
  useFinalCheckoutAsAuthoritative: boolean;
  separatelyDisplayedTaxBdt: number;
  taxInclusion: TaxInclusion;
  additionalPaymentFeePct: number;
  additionalPaymentFeeFixedBdt: number;
  feeAlreadyIncluded: boolean;
  referenceUsdAmount: number | null;
}

export interface CustomMethodConfig {
  methodLabel: string;
  amountBasis: 'usd' | 'bdt';
  merchantUsdAmount: number;
  merchantBdtAmount: number;
  exchangeRateBdt: number;
  conversionMarkupPct: number;
  percentageFeePct: number;
  fixedFeeBdt: number;
  taxPct: number;
  taxTreatment: TaxInclusion;
  referenceUsdAmount: number | null;
}

export interface UniversalCalculatorInput {
  paymentMethod: PaymentMethodId;
  mode: TransactionMode;
  activeCurrency: SupportedCurrency;
  foreignCurrencyAmount: number;
  foreignToUsdRate: number;
  redotpay: RedotPayConfig;
  bankCardBdt: BankCardBdtConfig;
  bankCardUsd: BankCardUsdConfig;
  googlePlayBdt: StoreLocalBdtConfig;
  appleAppStoreBdt: StoreLocalBdtConfig;
  custom: CustomMethodConfig;
  extraTaxes: TaxItem[];
  extraFees: FeeItem[];
}

export interface CalculationLineItem {
  id: string;
  label: string;
  amountBdt: number;
  formulaNote: string;
  group:
    | 'base'
    | 'conversion'
    | 'cashout'
    | 'send_money'
    | 'bank_card'
    | 'tax'
    | 'other'
    | 'informational';
  isEstimate: boolean;
  isIncludedOnly?: boolean;
}

export interface UniversalCalculationResult {
  paymentMethod: PaymentMethodId;
  mode: TransactionMode;
  merchantUsdAmount: number | null;
  usdtRequired: number | null;
  effectiveConversionFactor: number | null;
  baseCostBdt: number;
  conversionChargesBdt: number;
  cashOutChargesBdt: number;
  sendMoneyFeeBdt: number;
  bankChargesBdt: number;
  cardFeesBdt: number;
  supplierTaxBdt: number;
  bankTaxBdt: number;
  providerTaxBdt: number;
  totalTaxBdt: number;
  includedTaxInformationalBdt: number;
  otherChargesBdt: number;
  totalBeforeBkashFeesBdt: number | null;
  totalWithCashOutBeforeSendMoneyBdt: number | null;
  effectiveRateBeforeBkash: number | null;
  totalAcquisitionCostBdt: number;
  effectiveBdtPerUsd: number | null;
  costBasis: 'actual' | 'estimated' | 'mixed';
  hasUnverifiedTax: boolean;
  warnings: string[];
  breakdown: CalculationLineItem[];
}

export type ProfitType =
  | 'fixed_bdt'
  | 'percentage'
  | 'custom_selling_price'
  | 'minimum_profit_target';

export type PriceRoundingRule =
  | 'none'
  | 'nearest_1'
  | 'nearest_5'
  | 'nearest_10'
  | 'nearest_50'
  | 'custom';

export interface ProductRecord {
  id: string;
  name: string;
  category: string;
  supplierMerchant: string;
  paymentMethod: PaymentMethodId;
  profileId?: string;
  priceBasis: 'USD' | 'BDT';
  priceUsd: number;
  priceBdt: number;
  costMode: TransactionMode;
  actualTotalCostOverrideBdt: number | null;
  supplierChargesBdt: number;
  extraPaymentFeesBdt: number;
  supplierTaxPct: number;
  supplierTaxIncluded: boolean;
  profitType: ProfitType;
  fixedProfitBdt: number;
  profitPct: number;
  customSellingPriceBdt: number;
  minimumProfitBdt: number;
  desiredMarginPct: number;
  customerVatPct: number;
  vatIncludedInSellingPrice: boolean;
  roundingRule: PriceRoundingRule;
  customRoundingStep: number;
  notes?: string;
  updatedAt: string;
}

export interface ProductPricingResult {
  basePurchaseCostBdt: number;
  effectiveUsdRateUsed: number | null;
  supplierChargesBdt: number;
  paymentFeesBdt: number;
  supplierTaxBdt: number;
  supplierTaxInformationalBdt: number;
  totalAcquisitionCostBdt: number;
  targetProfitBdt: number;
  sellingPriceBeforeVatBdt: number;
  sellingVatBdt: number;
  recommendedSellingPriceBdt: number;
  roundedSellingPriceBdt: number;
  finalNetRevenueExclVatBdt: number;
  finalSellingVatBdt: number;
  grossProfitBdt: number;
  netProfitBdt: number;
  profitMarginPct: number;
  markupPct: number;
  isActualCost: boolean;
  warnings: string[];
}

export interface PaymentProfile {
  id: string;
  name: string;
  paymentMethod: PaymentMethodId;
  isDefault: boolean;
  description: string;
  usdtBuyRateBdt: number;
  redotPayConversionFeePct: number;
  bkashCashOutPct: number;
  bkashCashOutFixedBdt: number;
  bkashSendMoneyFeeBdt: number;
  applySendMoneyFee: boolean;
  bankAppliedExchangeRateBdt: number;
  fxMarkupPct: number;
  vatOnMarkupPct: number;
  vatOnMarkupEnabled: boolean;
  transactionTaxPct: number;
  transactionTaxTreatment: TaxInclusion;
  cardFeePct: number;
  cardFeeFixedBdt: number;
  bankProcessingChargeBdt: number;
  otherFixedChargesBdt: number;
  updatedAt: string;
}

export interface TransactionRecord {
  id: string;
  date: string; // YYYY-MM-DD
  merchant: string;
  product: string;
  paymentMethod: PaymentMethodId;
  profileName?: string;
  mode: TransactionMode;
  usdAmount: number | null;
  usdtDeducted?: number | null;
  usdtOrUsdRateBdt?: number | null;
  bdtBaseAmount: number;
  totalCostBdt: number;
  effectiveUsdRate: number | null;
  taxBdt: number;
  otherChargesBdt: number;
  notes: string;
  isExample?: boolean;
  breakdownSnapshot?: CalculationLineItem[];
  createdAt: string;
}

export interface ComparisonRow {
  paymentMethod: PaymentMethodId;
  label: string;
  comparable: boolean;
  incomparableReason?: string;
  totalCostBdt: number | null;
  effectiveUsdRate: number | null;
  totalChargesAndTaxBdt: number | null;
  costBasis: 'actual' | 'estimated' | 'mixed';
  isLowest: boolean;
  isHighest: boolean;
  differenceFromLowestBdt: number | null;
  savingsVsHighestPct: number | null;
}

export interface DollarKothayKotoState {
  version: number;
  settings: GlobalSettings;
  calculator: UniversalCalculatorInput;
  profiles: PaymentProfile[];
  products: ProductRecord[];
  transactions: TransactionRecord[];
}
