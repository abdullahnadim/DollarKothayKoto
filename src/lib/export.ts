import { PAYMENT_METHOD_LABELS } from './defaults';
import { formatBdt, formatUsd } from './format';
import type {
  DollarKothayKotoState,
  TransactionRecord,
  UniversalCalculationResult,
} from './types';

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTransactionsCsv(transactions: TransactionRecord[]): string {
  const headers = [
    'Date',
    'Merchant',
    'Product',
    'Payment Method',
    'Profile',
    'Mode',
    'USD Amount',
    'USDT Deducted',
    'Rate (BDT)',
    'Base Cost (BDT)',
    'Tax (BDT)',
    'Other Charges (BDT)',
    'Total Cost (BDT)',
    'Effective USD Rate (BDT)',
    'Notes',
  ];

  const rows = transactions.map((tx) => [
    tx.date,
    tx.merchant,
    tx.product,
    PAYMENT_METHOD_LABELS[tx.paymentMethod],
    tx.profileName ?? '',
    tx.mode,
    tx.usdAmount ?? '',
    tx.usdtDeducted ?? '',
    tx.usdtOrUsdRateBdt ?? '',
    tx.bdtBaseAmount.toFixed(2),
    tx.taxBdt.toFixed(2),
    tx.otherChargesBdt.toFixed(2),
    tx.totalCostBdt.toFixed(2),
    tx.effectiveUsdRate !== null ? tx.effectiveUsdRate.toFixed(2) : '',
    tx.notes,
  ]);

  return [headers, ...rows]
    .map((row) => row.map(escapeCsvCell).join(','))
    .join('\r\n');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Generates an Excel-compatible SpreadsheetML (.xls) XML workbook with clean typed cells.
 */
export function buildTransactionsExcelXml(transactions: TransactionRecord[]): string {
  const headers = [
    'Date',
    'Merchant',
    'Product',
    'Payment Method',
    'Profile',
    'Mode',
    'USD Amount',
    'USDT Deducted',
    'Rate (BDT)',
    'Base Cost (BDT)',
    'Tax (BDT)',
    'Other Charges (BDT)',
    'Total Cost (BDT)',
    'Effective USD Rate (BDT)',
    'Notes',
  ];

  const headerCells = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
    )
    .join('');

  const dataRows = transactions
    .map((tx) => {
      const strCell = (v: string) =>
        `<Cell><Data ss:Type="String">${escapeXml(v)}</Data></Cell>`;
      const numCell = (v: number | null | undefined) =>
        v !== null && v !== undefined && Number.isFinite(v)
          ? `<Cell><Data ss:Type="Number">${v}</Data></Cell>`
          : `<Cell><Data ss:Type="String"></Data></Cell>`;

      return `<Row>${[
        strCell(tx.date),
        strCell(tx.merchant),
        strCell(tx.product),
        strCell(PAYMENT_METHOD_LABELS[tx.paymentMethod]),
        strCell(tx.profileName ?? ''),
        strCell(tx.mode),
        numCell(tx.usdAmount),
        numCell(tx.usdtDeducted),
        numCell(tx.usdtOrUsdRateBdt),
        numCell(tx.bdtBaseAmount),
        numCell(tx.taxBdt),
        numCell(tx.otherChargesBdt),
        numCell(tx.totalCostBdt),
        numCell(tx.effectiveUsdRate),
        strCell(tx.notes),
      ].join('')}</Row>`;
    })
    .join('\n');

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1"/>
   <Interior ss:Color="#F2F2EE" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="DollarKothayKoto Transactions">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`;
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function buildCalculationSummaryText(
  result: UniversalCalculationResult
): string {
  const lines = [
    `DollarKothayKoto Cost Breakdown — ${PAYMENT_METHOD_LABELS[result.paymentMethod]} (${result.mode.toUpperCase()})`,
    result.merchantUsdAmount !== null
      ? `Merchant USD: ${formatUsd(result.merchantUsdAmount)}`
      : null,
    result.usdtRequired !== null
      ? `USDT Deducted/Required: ${result.usdtRequired.toFixed(4)} USDT (Factor: ${result.effectiveConversionFactor?.toFixed(4)}x)`
      : null,
    `Base Cost: ${formatBdt(result.baseCostBdt)}`,
    result.conversionChargesBdt > 0
      ? `Conversion Spread / Markup: ${formatBdt(result.conversionChargesBdt)}`
      : null,
    result.cashOutChargesBdt > 0
      ? `Cash-Out Charges: ${formatBdt(result.cashOutChargesBdt)}`
      : null,
    result.sendMoneyFeeBdt > 0
      ? `Send Money Fee: ${formatBdt(result.sendMoneyFeeBdt)}`
      : null,
    result.bankChargesBdt + result.cardFeesBdt > 0
      ? `Bank & Card Fees: ${formatBdt(result.bankChargesBdt + result.cardFeesBdt)}`
      : null,
    result.totalTaxBdt > 0 ? `Tax & VAT: ${formatBdt(result.totalTaxBdt)}` : null,
    result.otherChargesBdt > 0
      ? `Other Charges: ${formatBdt(result.otherChargesBdt)}`
      : null,
    `Total Acquisition Cost: ${formatBdt(result.totalAcquisitionCostBdt)}`,
    result.effectiveBdtPerUsd !== null
      ? `Effective USD Rate: ${formatBdt(result.effectiveBdtPerUsd)} / USD`
      : null,
  ].filter(Boolean);

  return lines.join('\n');
}

export function isValidPersistedState(data: unknown): data is DollarKothayKotoState {
  if (!data || typeof data !== 'object') return false;
  const obj = data as Record<string, unknown>;
  return (
    typeof obj.version === 'number' &&
    typeof obj.settings === 'object' &&
    obj.settings !== null &&
    typeof obj.calculator === 'object' &&
    obj.calculator !== null &&
    Array.isArray(obj.profiles) &&
    Array.isArray(obj.products) &&
    Array.isArray(obj.transactions)
  );
}
