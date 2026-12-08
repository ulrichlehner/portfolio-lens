// Port of io.portfoliolens.source.PpModel: the parts of PP REST v1 responses that Lens reads. Dates are ISO text
// (YYYY-MM-DD, date-times YYYY-MM-DDTHH:MM:SS); a value PP did not send or cannot define is null, never zero.
import type { Dec } from "../core/decimal.ts";

export interface ApiVersion {
  readonly apiVersion: string;
  readonly applicationVersion: string | null;
}

/** The major version number, or -1 when it cannot be read. */
export function major(version: ApiVersion): number {
  const text = version.apiVersion.split(".", 1)[0];
  return /^[+-]?\d+$/.test(text) && Math.abs(Number(text)) <= 2 ** 31 - 1 ? Number(text) : -1;
}

/** An enabled file. The path is never shown on the page or logged. */
export interface PpFile {
  readonly id: string;
  readonly alias: string | null;
  readonly label: string;
  readonly path: string;
}

/** A file for logs: id and alias, never the path. */
export function describeFile(file: PpFile): string {
  return `PpFile[id=${file.id}, alias=${file.alias ?? ""}]`;
}

export interface MonetaryValue {
  readonly value: Dec;
  readonly currency: string;
}

export interface Price {
  readonly value: Dec;
  readonly currency: string;
  readonly date: string | null;
}

/** Holding types Lens knows; the set is open in PP, other values stay as text. */
export const INSTRUMENT = "instrument";
export const CASH_ACCOUNT = "cash-account";

export interface Holding {
  readonly type: string;
  readonly uuid: string;
  readonly name: string;
  readonly shares: Dec | null;
  readonly price: Price | null;
  readonly valuation: MonetaryValue;
  readonly weight: Dec;
  readonly localValuation: MonetaryValue | null;
}

export const isInstrument = (holding: Holding) => holding.type === INSTRUMENT;
export const isCashAccount = (holding: Holding) => holding.type === CASH_ACCOUNT;

export interface Holdings {
  readonly date: string;
  readonly reportingCurrency: string;
  readonly totalAssets: MonetaryValue;
  readonly items: readonly Holding[];
}

export interface Instrument {
  readonly uuid: string;
  readonly name: string;
  readonly currencyCode: string | null;
  readonly isin: string | null;
  readonly wkn: string | null;
  readonly tickerSymbol: string | null;
}

/**
 * The value change of a period as PP reports it. All amounts are in the reporting currency; fees and taxes are
 * negative, so the fields add up to the closing value.
 */
export interface PerformanceBreakdown {
  readonly openingValue: Dec;
  readonly unrealizedCapitalGains: Dec;
  readonly realizedCapitalGains: Dec;
  readonly income: Dec;
  readonly fees: Dec;
  readonly taxes: Dec;
  readonly currencyGains: Dec;
  readonly netDeposits: Dec;
  readonly closingValue: Dec;
}

/** The performance-driven change: closing value less opening value and net deposits. */
export function performanceChange(breakdown: PerformanceBreakdown): Dec {
  return breakdown.closingValue.minus(breakdown.openingValue).minus(breakdown.netDeposits);
}

/** Returns that PP cannot define are null, never zero. */
export interface Performance {
  readonly openingDate: string;
  readonly closingDate: string;
  readonly reportingCurrency: string;
  readonly ttwror: Dec | null;
  readonly irr: Dec | null;
  readonly breakdown: PerformanceBreakdown;
}

/** Amounts in the reporting currency of the enclosing {@link InstrumentPerformances}. */
export interface InstrumentValuation {
  readonly shares: Dec;
  readonly openingValue: Dec;
  readonly closingValue: Dec;
  readonly periodCostBasis: Dec;
}

export interface InstrumentGains {
  readonly realizedCapitalGains: Dec;
  readonly realizedCurrencyComponent: Dec;
  readonly unrealizedCapitalGains: Dec;
  readonly unrealizedCurrencyComponent: Dec;
}

export interface InstrumentIncome {
  readonly dividends: Dec;
  readonly dividendCount: number;
  readonly lastDividend: string | null;
}

/** Fees and taxes are positive magnitudes here. */
export interface InstrumentExpenses {
  readonly fees: Dec;
  readonly taxes: Dec;
}

/** Fees and taxes together: the costs of an instrument in a period. */
export function costs(expenses: InstrumentExpenses): Dec {
  return expenses.fees.plus(expenses.taxes);
}

export interface InstrumentMoneyWeighted {
  readonly irr: Dec | null;
}

export interface InstrumentTimeWeighted {
  readonly ttwror: Dec | null;
  readonly ttwrorAnnualized: Dec | null;
}

export interface InstrumentRisk {
  readonly volatility: Dec | null;
  readonly semiVolatility: Dec | null;
  readonly maxDrawdown: Dec | null;
  readonly longestDrawdownDays: number;
}

/** One instrument's performance; a metric group PP did not send is null. */
export interface InstrumentPerformance {
  readonly uuid: string;
  readonly name: string;
  readonly currencyCode: string;
  readonly valuation: InstrumentValuation | null;
  readonly gains: InstrumentGains | null;
  readonly income: InstrumentIncome | null;
  readonly expenses: InstrumentExpenses | null;
  readonly moneyWeighted: InstrumentMoneyWeighted | null;
  readonly timeWeighted: InstrumentTimeWeighted | null;
  readonly risk: InstrumentRisk | null;
}

export interface InstrumentPerformances {
  readonly openingDate: string;
  readonly closingDate: string;
  readonly reportingCurrency: string;
  readonly items: readonly InstrumentPerformance[];
}

export const TRADE_OPEN = "open";
export const TRADE_CLOSED = "closed";
export const TRADE_LONG = "long";
export const TRADE_SHORT = "short";

/**
 * One trade; with per-lot grouping, one lot. Status and direction keep the text PP sent, so a value Lens does not
 * know is carried along instead of failing. Entry value, exit value and profit are null where PP cannot define them
 * (always for a short trade).
 */
export interface Trade {
  readonly status: string;
  readonly direction: string;
  readonly instrumentUuid: string;
  readonly instrumentName: string;
  readonly start: string;
  readonly end: string | null;
  readonly shares: Dec;
  readonly entryValue: Dec | null;
  readonly exitValue: Dec | null;
  readonly profitLoss: Dec | null;
  readonly returnRate: Dec | null;
  readonly holdingPeriodDays: number;
}

export const isLong = (trade: Trade) => trade.direction === TRADE_LONG;
export const isShort = (trade: Trade) => trade.direction === TRADE_SHORT;

/** A security PP could not reconcile; it contributes no trades. The code is an open set. */
export interface TradeWarning {
  readonly instrumentUuid: string;
  readonly instrumentName: string;
  readonly code: string;
}

export interface Trades {
  readonly reportingCurrency: string;
  readonly valuationDate: string;
  readonly items: readonly Trade[];
  readonly warnings: readonly TradeWarning[];
}
