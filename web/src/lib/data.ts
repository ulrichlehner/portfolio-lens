// The page data (lens-data.json, schema 1): only the parts this page reads. Amounts are in major units of the
// reporting currency, returns and shares are fractions.

import type { Today } from './today';

export type PeriodKind = 'YEAR_TO_DATE' | 'ONE_YEAR' | 'TWO_YEARS' | 'THREE_YEARS' | 'FIVE_YEARS' | 'TEN_YEARS' | 'SINCE_FIRST_TRADE';
export type Level = 'ABOUT_LEVEL' | 'BEHIND_WITHIN' | 'AHEAD_WITHIN' | 'CLEARLY_BEHIND' | 'CLEARLY_AHEAD';

export interface AfterTax {
  portfolio: number;
  benchmark: number;
  difference: number;
  portfolioReturn: number;
  benchmarkReturn: number;
  points: number;
  wholeHistory: boolean;
}

export interface MoneyComparison {
  difference: number;
  portfolioReturn: number;
  benchmarkReturn: number;
  points: number;
  coverage: number;
  afterTax: AfterTax | null;
}

export interface GrowthPoint {
  date: string;
  portfolio: number;
  benchmark: number;
  gold: number | null;
}

export interface Driver {
  name: string;
  amount: number;
}

export interface Period {
  kind: PeriodKind;
  label: string;
  beforeTax: MoneyComparison | null;
  gold: MoneyComparison | null;
  valueChange: number | null;
  compare: {
    portfolio: number | null;
    benchmark: number | null;
    excess: number | null;
    ttwror: number | null;
    growth: GrowthPoint[];
    reading: { difference: number; swing: number; level: Level } | null;
    drivers: { againstBenchmark: boolean; drags: Driver[]; lifts: Driver[] };
    /** since 1.2.0: the gap per quarter or calendar year; null without the money comparison */
    stretches?: Stretch[] | null;
  };
}

export interface Stretch {
  kind: 'QUARTER' | 'YEAR';
  opening: string;
  closing: string;
  difference: number;
  partial: boolean;
}

/** A holding in a period, as Portfolio Performance reports it. */
export interface InstrumentResult {
  kind: string;
  performance: {
    uuid: string;
    name: string;
    valuation: { closingValue: number; openingValue: number } | null;
    timeWeighted: { ttwror: number | null } | null;
  };
}

/** A holding against the same money in the benchmark. */
export interface InstrumentBenchmark {
  uuid: string;
  capital: number;
  moneyExcess: number | null;
  benchmarkReturn: number | null;
  excessReturn: number | null;
  partial: boolean;
}

export interface PeriodWindow {
  kind: PeriodKind;
  opening: string;
  closing: string;
  available: boolean;
}

export interface Comparison {
  role: 'benchmark' | 'gold';
  isin: string;
  name: string | null;
  state: string;
  lastPriceDate: string | null;
}

export interface Measure {
  metric: string;
  label: string | null;
  period: PeriodKind | null;
  value: number | null;
}

export interface Signal {
  kind: string;
  subject: { type?: string; name?: string; label?: string; uuid?: string; firstName?: string; secondName?: string; instrumentName?: string };
  measures: Measure[];
  ordering: number;
  threshold: number;
}

export interface Segment {
  kind: string;
  fraction: number;
  value: number;
}

export interface BetRow {
  key: string;
  label: string;
  core: boolean;
  members: { name: string; overlap: number | null }[];
  share: number;
  moneyExcess: number;
  perYear: number | null;
  sold: boolean;
  verdict: { kind: 'TOO_SHORT' | 'LUCK' | 'DISTINGUISHABLE'; months: number; yearsNeeded: number | null } | null;
}

export interface Strategy {
  cost: {
    fees: number;
    taxes: number;
    running: number;
    total: number;
    unknownTer: string[];
    years: number;
    /** since 1.3.0 */
    funds?: { portfolio: number; benchmark: number; unknown: string[] } | null;
  } | null;
  evidence: {
    years: { year: number; portfolio: number; benchmark: number }[];
    months: number;
    risk: { months: number; meanExcess: number; trackingError: number; informationRatio: number | null } | null;
  } | null;
  bets: {
    rows: BetRow[];
    uncompared: string[];
    benchmarkMissing: boolean;
    coreNamed: boolean;
    leftOut: Record<string, number>;
  } | null;
}

/** A held fund or share (since 1.5.0): the parts "Today" reads. */
export interface HeldPosition {
  uuid: string;
  name: string;
  shares: number;
  value: number;
  price: number;
  quote: { value: number; currency: string; date: string | null } | null;
}

export interface PageData {
  schemaVersion: string;
  generatedAt: string;
  run: { file: string; zone: string; nextAttempt?: string | null };
  comparisons: Comparison[];
  performance: {
    state: string;
    reportingCurrency: string;
    periods: PeriodWindow[];
    results: { period: PeriodWindow; performance: { ttwror: number; breakdown: { closingValue: number } }; instruments?: InstrumentResult[] }[];
    benchmarks?: { period: PeriodWindow; instruments: InstrumentBenchmark[] }[];
    taxRate: { rate: number; set: boolean } | null;
    valuationDate: string | null;
    comparisonStart?: string | null;
  };
  periods: Period[];
  lookThrough: Record<string, { currencyCode: string; coverage: { segments: Segment[] } | null; denominator: { amount: number; currency: string } | null }>;
  signals: { kinds: { kind: string; count: number; signals: Signal[] }[] };
  signalCount: number;
  strategy?: Strategy | null;
  positions?: HeldPosition[];
  /** since 1.7.0 */
  today?: Today | null;
}

export const SCHEMA_MAJOR = 1;

/** The page data embedded in the page, or null when the page holds none. */
export function embedded(doc: Document = document): PageData | null {
  const text = doc.getElementById('lens-data')?.textContent?.trim();
  if (!text) return null;
  const data = JSON.parse(text) as PageData;
  if (Number(String(data.schemaVersion).split('.')[0]) !== SCHEMA_MAJOR) throw new Error(`unsupported page data ${data.schemaVersion}`);
  return data;
}

export const benchmarkOf = (data: PageData) => data.comparisons.find((c) => c.role === 'benchmark') ?? null;
/** Gold when it has prices, also older ones (STALE): the benchmark counts then too. The chart leaves it out without a value per point. */
export const goldOf = (data: PageData) => data.comparisons.find((c) => c.role === 'gold' && c.lastPriceDate != null) ?? null;

/** Periods the page can show: available, with a result. */
export function shownPeriods(data: PageData): Period[] {
  const available = new Set(data.performance.periods.filter((p) => p.available).map((p) => p.kind));
  return data.periods.filter((p) => available.has(p.kind));
}

/** The period a view opens with: all of it, or the longest one that can be compared (periods run from short to long). */
export function defaultPeriod(kinds: PeriodKind[]): PeriodKind {
  return kinds.includes('SINCE_FIRST_TRADE') ? 'SINCE_FIRST_TRADE' : (kinds.at(-1) ?? 'SINCE_FIRST_TRADE');
}

export function windowOf(data: PageData, kind: PeriodKind): PeriodWindow | undefined {
  return data.performance.periods.find((p) => p.kind === kind);
}

/** Prices up to this many days before the valuation date are normal: weekends, holidays and the closing price of yesterday. */
const OLD_AFTER_DAYS = 7;
const DAY_MS = 86_400_000;

/** The day of the next provider request in the zone of the run, when it is more than a day after the run; else null. */
export function nextAsk(data: PageData): string | null {
  const next = data.run.nextAttempt;
  if (!next || Date.parse(next) - Date.parse(data.generatedAt) <= DAY_MS) return null;
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: data.run.zone === 'Z' ? 'UTC' : data.run.zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(next));
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export interface OldPrices {
  upTo: string;
  next: string | null;
}

/** The day the comparison ends on when it is more than a week before the valuation date, else null. */
export function oldPrices(data: PageData): OldPrices | null {
  const upTo = data.performance.periods[0]?.closing;
  const today = data.performance.valuationDate;
  if (!upTo || !today || (Date.parse(today) - Date.parse(upTo)) / DAY_MS <= OLD_AFTER_DAYS) return null;
  return { upTo, next: nextAsk(data) };
}

/** Years between two ISO dates, by 365.25 days. */
export function years(opening: string, closing: string): number {
  return (Date.parse(closing) - Date.parse(opening)) / 31_557_600_000;
}

/** A total return as a yearly rate; the total itself for periods up to a year. */
export function perYear(total: number, y: number): number {
  return y <= 1 ? total : Math.pow(1 + total, 1 / y) - 1;
}

/** The share of the portfolio the look-through reached down to companies, or null. */
export function coverage(data: PageData): number | null {
  const seg = data.lookThrough.COMPANY?.coverage?.segments.find((s) => s.kind === 'COMPANIES');
  return seg ? seg.fraction : null;
}

/** Signals in the order of the Signals view: by kind, then by ordering, largest first. */
export function signalsInOrder(data: PageData): Signal[] {
  return data.signals.kinds.flatMap((k) => [...k.signals].sort((a, b) => b.ordering - a.ordering));
}
