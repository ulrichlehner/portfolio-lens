// Port of io.portfoliolens.core.PerformanceAnalysis: derives, for one period, the money contribution of each
// instrument, the reconciliation to the portfolio result, the holding windows from the lots, and the contribution per
// instrument kind. Pure calculation on what PP reported. Amounts are in the reporting currency. Nothing here applies a
// benchmark: the lot windows carry the capital and dates a benchmark step needs.
import { daysBetween, isAfter, isBefore, plusYears } from "./dates.ts";
import { Dec } from "./decimal.ts";
import { INSTRUMENT_KINDS, type InstrumentKind } from "./instrument_kind.ts";
import { DECIMAL64 } from "./monthly_returns.ts";
import type { Period } from "./performance_periods.ts";
import {
  type InstrumentPerformance,
  type InstrumentPerformances,
  isLong,
  isShort,
  type Performance,
  performanceChange,
  type Trade,
  type Trades,
} from "../source/pp_model.ts";

/** An instrument held for fewer days than this within a period is a short holding. */
export const SHORT_HOLDING_DAYS = 30;

/** Why a lot has no window for the benchmark comparison. */
export type LotExclusion =
  /** A short trade has no entry value. */
  | "SHORT"
  /** The direction is not one Lens knows. */
  | "UNKNOWN_DIRECTION"
  /** The lot started inside the period and PP reports no entry value. */
  | "NO_ENTRY_VALUE"
  /** The lot was carried into the period and the opening value or the shares at the opening are unknown. */
  | "NO_OPENING_CAPITAL";

/**
 * A lot within a period, from start to end (the closing date for a lot that is still open). `capital` is the amount a
 * benchmark would have been invested with at the start: the entry value for a lot that started inside the period,
 * otherwise the lot's share of the instrument's opening value. A lot without capital is excluded, with a reason.
 */
export interface LotWindow {
  readonly instrumentUuid: string;
  readonly start: string;
  readonly end: string;
  readonly startedInPeriod: boolean;
  readonly open: boolean;
  readonly shares: Dec;
  readonly capital: Dec | null;
  readonly exclusion: LotExclusion | null;
}

export const lotIncluded = (lot: LotWindow) => lot.capital != null;
export const lotDays = (lot: LotWindow) => daysBetween(lot.start, lot.end);

/** The span from the earliest to the latest lot window of an instrument. */
export interface HoldingWindow {
  readonly start: string;
  readonly end: string;
}

export const holdingDays = (window: HoldingWindow) => daysBetween(window.start, window.end);
export const shortHolding = (window: HoldingWindow) => holdingDays(window) < SHORT_HOLDING_DAYS;
/** Annualized returns are meaningful only from one year on. */
export const atLeastOneYear = (window: HoldingWindow) => !isBefore(window.end, plusYears(window.start, 1));

/**
 * One instrument in a period. `contribution` is realized and unrealized gains plus dividends less fees and taxes;
 * `currencyPart` the currency components, part of the gains; `annualizedReturn` only for a holding window of a year
 * or more; `incomplete` when PP reported a trade warning; `lots` all lots open in the period with exclusions marked;
 * `trades` the per-lot trades for the mirror of its cash flows, empty when PP reported a trade warning.
 */
export interface InstrumentResult {
  readonly performance: InstrumentPerformance;
  readonly kind: InstrumentKind;
  readonly contribution: Dec;
  readonly currencyPart: Dec;
  readonly annualizedReturn: Dec | null;
  readonly holdingWindow: HoldingWindow | null;
  readonly shortHolding: boolean;
  readonly incomplete: boolean;
  readonly lots: readonly LotWindow[];
  readonly trades: readonly Trade[];
}

export interface KindTotal {
  readonly kind: InstrumentKind;
  readonly contribution: Dec;
  readonly currencyPart: Dec;
  readonly instruments: number;
}

/**
 * One period. `performanceChange` is closing value less opening value and net deposits; `cashAndOther` that less the
 * instrument contributions; `kinds` one total per kind in the order fund, share, other.
 */
export interface PeriodResult {
  readonly period: Period;
  readonly performance: Performance;
  readonly instruments: readonly InstrumentResult[];
  readonly performanceChange: Dec;
  readonly cashAndOther: Dec;
  readonly kinds: readonly KindTotal[];
}

export function instrumentContributions(result: PeriodResult): Dec {
  return result.instruments.reduce((sum, i) => sum.plus(i.contribution), new Dec(0));
}

export function includedLots(result: PeriodResult): LotWindow[] {
  return result.instruments.flatMap((i) => i.lots).filter(lotIncluded);
}

/** The local date of an ISO date-time. */
const day = (dateTime: string) => dateTime.substring(0, 10);

/** The date of the earliest trade start, null without trades. */
export function firstTradeDate(trades: Trades): string | null {
  return trades.items.map((t) => day(t.start)).sort()[0] ?? null;
}

/** The money contribution of an instrument; a metric group PP did not send counts as zero. */
export function contribution(item: InstrumentPerformance): Dec {
  const gains = item.gains ? item.gains.realizedCapitalGains.plus(item.gains.unrealizedCapitalGains) : new Dec(0);
  const dividends = item.income ? item.income.dividends : new Dec(0);
  const costs = item.expenses ? item.expenses.fees.plus(item.expenses.taxes) : new Dec(0);
  return gains.plus(dividends).minus(costs);
}

/** The currency part of the contribution: the sum of the realized and unrealized currency components. */
export function currencyPart(item: InstrumentPerformance): Dec {
  return item.gains ? item.gains.realizedCurrencyComponent.plus(item.gains.unrealizedCurrencyComponent) : new Dec(0);
}

/** `kindOf` gives the kind of an instrument by uuid, from the provider classification. */
export function analyse(
  period: Period,
  performance: Performance,
  instruments: InstrumentPerformances,
  trades: Trades,
  kindOf: (uuid: string) => InstrumentKind,
): PeriodResult {
  const warned = new Set(trades.warnings.map((w) => w.instrumentUuid));
  const tradesByInstrument = new Map<string, Trade[]>();
  for (const trade of trades.items) {
    const list = tradesByInstrument.get(trade.instrumentUuid) ?? [];
    list.push(trade);
    tradesByInstrument.set(trade.instrumentUuid, list);
  }
  const results = instruments.items.map((item) =>
    instrument(period, item, tradesByInstrument.get(item.uuid) ?? [], warned.has(item.uuid), kindOf(item.uuid))
  );
  const change = performanceChange(performance.breakdown);
  const sum = results.reduce((total, r) => total.plus(r.contribution), new Dec(0));
  return {
    period,
    performance,
    instruments: results,
    performanceChange: change,
    cashAndOther: change.minus(sum),
    kinds: kinds(results),
  };
}

function kinds(results: readonly InstrumentResult[]): KindTotal[] {
  return INSTRUMENT_KINDS.map((kind) => {
    const of = results.filter((r) => r.kind === kind);
    return {
      kind,
      contribution: of.reduce((sum, r) => sum.plus(r.contribution), new Dec(0)),
      currencyPart: of.reduce((sum, r) => sum.plus(r.currencyPart), new Dec(0)),
      instruments: of.length,
    };
  });
}

function instrument(
  period: Period,
  item: InstrumentPerformance,
  trades: readonly Trade[],
  warned: boolean,
  kind: InstrumentKind,
): InstrumentResult {
  const lots = warned ? [] : lotsOf(period, item, trades);
  const included = lots.filter(lotIncluded);
  const window: HoldingWindow | null = warned || included.length === 0 ? null : {
    start: included.map((l) => l.start).sort()[0],
    end: included.map((l) => l.end).sort().at(-1)!,
  };
  const annualized = item.timeWeighted?.ttwrorAnnualized ?? null;
  return {
    performance: item,
    kind,
    contribution: contribution(item),
    currencyPart: currencyPart(item),
    annualizedReturn: annualized != null && window != null && atLeastOneYear(window) ? annualized : null,
    holdingWindow: window,
    shortHolding: window != null && shortHolding(window),
    incomplete: warned,
    lots,
    trades: warned ? [] : trades,
  };
}

function lotsOf(period: Period, item: InstrumentPerformance, trades: readonly Trade[]): LotWindow[] {
  const { opening, closing } = period;
  const open = trades.filter((t) => overlaps(t, opening, closing));
  // shares held at the opening date: the long lots that were already open then
  const sharesAtOpening = open.filter((t) => isLong(t) && !isAfter(day(t.start), opening))
    .reduce((sum, t) => sum.plus(t.shares), new Dec(0));
  const openingValue = item.valuation?.openingValue ?? null;
  return open.map((trade): LotWindow => {
    const start = day(trade.start);
    const inside = isAfter(start, opening);
    const tradeEnd = trade.end == null ? null : day(trade.end);
    const end = tradeEnd != null && isBefore(tradeEnd, closing) ? tradeEnd : closing;
    let capital: Dec | null = null;
    let exclusion: LotExclusion | null = null;
    if (isShort(trade)) exclusion = "SHORT";
    else if (!isLong(trade)) exclusion = "UNKNOWN_DIRECTION";
    else if (inside) {
      capital = trade.entryValue;
      if (capital == null) exclusion = "NO_ENTRY_VALUE";
    } else if (openingValue != null && sharesAtOpening.gt(0)) {
      capital = new Dec(new DECIMAL64(openingValue.mul(trade.shares)).div(sharesAtOpening));
    } else exclusion = "NO_OPENING_CAPITAL";
    return {
      instrumentUuid: item.uuid,
      start: inside ? start : opening,
      end,
      startedInPeriod: inside,
      open: trade.end == null,
      shares: trade.shares,
      capital,
      exclusion,
    };
  });
}

/**
 * A lot is open during the period when it started on or before the closing date and ended after the opening date. A
 * lot that ended on the opening date belongs to the opening balance.
 */
function overlaps(trade: Trade, opening: string, closing: string): boolean {
  if (isAfter(day(trade.start), closing)) return false;
  return trade.end == null || isAfter(day(trade.end), opening);
}

/** Lots of the instruments keyed by uuid, for a later benchmark step. */
export function lotsByInstrument(result: PeriodResult): Map<string, readonly LotWindow[]> {
  return new Map(result.instruments.map((i) => [i.performance.uuid, i.lots]));
}
