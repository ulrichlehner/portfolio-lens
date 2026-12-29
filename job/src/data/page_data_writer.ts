// Port of io.portfoliolens.data.PageData: writes the page data, every fact the page is built from, as JSON next to the
// page (change add-page-data-contract). It is a faithful serialization of the page input, so the page and the page data
// come from the same inputs. The text of `lens-data.json` is the text of the Java job, byte for byte.
//
// Port notes. Gson serializes the Java records by reflection; here each record has an encoder that lists its components.
// The type of an encoder lists every property of the TypeScript type, so a property that is not in the page data is
// named as `SKIP` (the wording of the page, and the members that exist only in this port) and none is forgotten. The
// figures a record derives without arguments (a gain, a difference) are encoded where Java adds them: a derived figure
// that does not exist for this value, such as a return on no capital, is left out.
//
// Numbers. A BigDecimal goes through the adapter of the Java code: trailing zeros stripped, never an exponent for a whole
// number, so its text is the shortest plain text of the value (`1E-7` where the exponent is below -6). An amount in minor
// units that the code turns into major units keeps the scale that BigDecimal.movePointLeft gives it (`12000.00`): that
// is carried here as the text of the number (`Num`). A Java double is written as Double.toString writes it. An int or
// long is its digits.
//
// Parity. The keys of every object are in alphabetical order (the Java code sorts them), so the order of the members
// does not matter. A row key that holds a map of several identifiers is written in the order of the map here; the Java map
// (`Map.of`) lists its entries in an order that changes with every JVM, so the golden files hold keys with one identifier.
import { basename, join } from "node:path";
import { type Dec } from "../core/decimal.ts";
import {
  benchmarkReturn,
  coverage,
  difference,
  portfolioReturn,
  taxStepAfter,
  taxStepExtra,
} from "../core/benchmark_comparison.ts";
import type {
  BeforeTax,
  InstrumentBenchmark,
  OpenLotBenchmark,
  PeriodBenchmark,
  TaxItem,
  TaxStep,
} from "../core/benchmark_comparison.ts";
import { holdingDays, instrumentContributions, lotDays } from "../core/performance_analysis.ts";
import type {
  HoldingWindow,
  InstrumentResult,
  KindTotal,
  LotWindow,
  PeriodResult,
} from "../core/performance_analysis.ts";
import type { FundOverlap } from "../core/fund_overlap.ts";
import { sharedCount } from "../core/fund_overlap.ts";
import { type Identifier, ISIN } from "../core/instrument_evidence.ts";
import { isDirect } from "../core/look_through_result.ts";
import type { Money } from "../core/money.ts";
import { swings } from "../core/excess_level.ts";
import type { Reading } from "../core/excess_level.ts";
import type { GrowthPoint, Risk, Year } from "../core/monthly_returns.ts";
import { yearExcess } from "../core/monthly_returns.ts";
import type { Period } from "../core/performance_periods.ts";
import { count as signalCount, signalsOf } from "../core/review_signals.ts";
import type {
  KindResult,
  Measure,
  Result as SignalsResult,
  Signal,
  Subject,
  Window as SignalWindow,
} from "../core/review_signals.ts";
import type { Company as LeaderCompany, Limits } from "../core/risk_budget.ts";
import type {
  Chain,
  Cost,
  Drag,
  Evidence,
  FundFees,
  Lot,
  Range,
  Sale,
  StrategyResult,
  Switch,
  Ter,
} from "../core/strategy_check.ts";
import { lotGain } from "../core/strategy_check.ts";
import type { Member, Row as BetRow, Scoreboard, Verdict } from "../core/bet_scoreboard.ts";
import type { TaxRate } from "../core/tax_rate.ts";
import { costs, performanceChange } from "../source/pp_model.ts";
import type {
  InstrumentExpenses,
  InstrumentGains,
  InstrumentIncome,
  InstrumentMoneyWeighted,
  InstrumentPerformance,
  InstrumentRisk,
  InstrumentTimeWeighted,
  InstrumentValuation,
  Performance,
  PerformanceBreakdown,
  Trade,
} from "../source/pp_model.ts";
import { Dec as DecimalClass } from "../core/decimal.ts";
import { IoError } from "../http/io_error.ts";
import { SYMBOL } from "../provider/eulerpool_fund_composition_provider.ts";
import { Num } from "../provider/provider_json.ts";
import { TICKER, WKN } from "../source/rest_valuation_adapter.ts";
import type { Usage } from "../core/composition_request_budget.ts";
import type { Progress } from "../core/company_enrichment_service.ts";
import * as AtomicFiles from "../job/atomic_files.ts";
import { durationText } from "../job/java_duration.ts";
import { type Out, quote } from "../job/gson.ts";
import { funds as fundRows } from "../page/fund_rows.ts";
import { listed } from "../page/look_through_data_status.ts";
import type { FundRef } from "../page/look_through_refresh_controller.ts";
import type { FundStatus, Model as DataStatus } from "../page/look_through_data_status.ts";
import { GROUPINGS } from "../page/look_through_grouping.ts";
import {
  type CategoryRow,
  companyKey,
  type CompanyRow,
  type ContributionRow,
  decomposedFractions,
  type DetailRow,
  type ExcludedRow,
  type GroupRow,
  LookThroughViewPresenter,
  type Model as ViewModel,
  type Row,
  type RowKey,
  type RowPart,
  type Segment,
  type Summary,
} from "../page/look_through_view_presenter.ts";
import type { LocalDateTime } from "../page/local_time.ts";
import type { Compare, Driver, Drivers, KindExcess } from "../page/performance_facts.ts";
import type { AfterTax as FactsAfterTax, Money as FactsMoney, Period as FactsPeriod } from "../page/page_facts.ts";
import { periods as pageFacts } from "../page/page_facts.ts";
import type { PageInput } from "../page/page_input.ts";
import {
  type Gold,
  type Growth,
  instrumentCount,
  type PerformanceInput,
  type PeriodStretches,
  type Stretch,
} from "../page/performance_input.ts";
import { identifiersKey } from "../core/session_composition_store.ts";
import type { Position, PricePoint } from "../core/positions.ts";
import type { GainParts, Today, TodayHolding, TodayPeriod, ValuePoint, YearlyReturn } from "../core/today.ts";
import type { Price } from "../source/pp_model.ts";

/** The file name next to `index.html`. */
export const FILE = "lens-data.json";

/** Version of the page data's shape; the major part changes when a field is removed or changes its meaning. */
export const SCHEMA_VERSION = "1.7.0";

/** The new page: the page Lens opens with (change switch-to-new-page, D1). */
export const MAIN_PAGE = "index.html";

/** The preview name of the new page before the switch; a run removes a leftover one. */
export const PREVIEW_PAGE = "lens-next.html";

const SLOT = '<script type="application/json" id="lens-data"></script>';

/** The page's tooltips name up to this many shared companies of a pair of funds. */
const SHARED_COMPANIES = 5;

type Tree = Map<string, Out>;

// ---------------------------------------------------------------------------------------------------------------------
// numbers

/** A BigDecimal as its unscaled value and scale. */
interface Scaled {
  readonly unscaled: bigint;
  readonly scale: number;
}

/** `BigDecimal.toString`. */
export function bigDecimalText({ unscaled, scale }: Scaled): string {
  if (scale === 0) return unscaled.toString();
  const negative = unscaled < 0n;
  const digits = (negative ? -unscaled : unscaled).toString();
  const adjusted = -scale + (digits.length - 1);
  const sign = negative ? "-" : "";
  if (scale > 0 && adjusted >= -6) {
    if (digits.length > scale) {
      return `${sign}${digits.substring(0, digits.length - scale)}.${digits.substring(digits.length - scale)}`;
    }
    return `${sign}0.${"0".repeat(scale - digits.length)}${digits}`;
  }
  const mantissa = digits.length > 1 ? `${digits[0]}.${digits.substring(1)}` : digits;
  return `${sign}${mantissa}E${adjusted > 0 ? "+" : ""}${adjusted}`;
}

/** The decimal as the adapter of the Java code writes it: no trailing zeros, no exponent for a whole number. */
function stripped(value: Dec): Scaled {
  if (value.isZero()) return { unscaled: 0n, scale: 0 };
  const scale = Math.max(0, value.decimalPlaces());
  return { unscaled: BigInt(value.mul(new DecimalClass(10).pow(scale)).toFixed(0)), scale };
}

export const decText = (value: Dec): string => bigDecimalText(stripped(value));

/** The scaled decimal of the text of a number node (a BigDecimal text or an int). */
export function scaledOfText(text: string): Scaled {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:E([+-]?\d+))?$/.exec(text);
  if (match == null) throw new RangeError(`not a number: ${text}`);
  const fraction = match[3] ?? "";
  const unscaled = BigInt(match[2] + fraction) * (match[1] === "-" ? -1n : 1n);
  return { unscaled, scale: fraction.length - Number(match[4] ?? 0) };
}

/** `Double.toString` (the shortest text that reads back as the same double). */
export function doubleText(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError("JSON forbids NaN and infinities");
  if (value === 0) return Object.is(value, -0) ? "-0.0" : "0.0";
  const shortest = Math.abs(value).toExponential();
  // Java writes at least two digits and picks the one closest to the value where one digit would do (4.9E-324)
  const twoDigits = Math.abs(value).toExponential(1);
  const [mantissa, exponentText] =
    (!shortest.split("e")[0].includes(".") && twoDigits[2] !== "0" && Number(twoDigits) === Math.abs(value)
      ? twoDigits
      : shortest)
      .split("e");
  const digits = mantissa.replace(".", "");
  const exponent = Number(exponentText);
  const sign = value < 0 ? "-" : "";
  if (exponent >= -3 && exponent < 7) {
    if (exponent < 0) return `${sign}0.${"0".repeat(-exponent - 1)}${digits}`;
    const whole = digits.padEnd(exponent + 1, "0");
    return `${sign}${whole.substring(0, exponent + 1)}.${whole.substring(exponent + 1) || "0"}`;
  }
  return `${sign}${digits[0]}.${digits.substring(1) || "0"}E${exponent}`;
}

const FRACTION_DIGITS = new Map<string, number>();

/** `Math.max(0, Currency.getInstance(code).getDefaultFractionDigits())`; 2 for a code that is no currency. */
function fractionDigits(currencyCode: string): number {
  let digits = FRACTION_DIGITS.get(currencyCode);
  if (digits == null) {
    try {
      digits = Math.max(
        0,
        new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions()
          .maximumFractionDigits ?? 2,
      );
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      digits = 2;
    }
    FRACTION_DIGITS.set(currencyCode, digits);
  }
  return digits;
}

/** An amount in minor units (cents) in major units (euros), as the page shows it: `BigDecimal.movePointLeft`. */
export function major(minor: Scaled, currencyCode: string): Num {
  return new Num(bigDecimalText({ unscaled: minor.unscaled, scale: minor.scale + fractionDigits(currencyCode) }));
}

// ---------------------------------------------------------------------------------------------------------------------
// encoders

/** A property of the type that is not part of the page data. */
const SKIP = Symbol("skip");

type Enc<T> = (value: T) => Out;

type Fields<T> = { readonly [K in keyof T]-?: Enc<T[K]> | typeof SKIP };

/** A record: the encoders of its components, and the figures that it derives; a derived figure that throws is left out. */
function record<T extends object>(
  fields: Fields<T>,
  derived: Readonly<Record<string, (value: T) => Out>> = {},
): Enc<T> {
  return (value) => {
    const out: Tree = new Map();
    for (const name of Object.keys(fields) as (keyof T & string)[]) {
      const encode = fields[name];
      if (encode !== SKIP) out.set(name, (encode as Enc<T[keyof T]>)(value[name]));
    }
    for (const [name, figure] of Object.entries(derived)) {
      try {
        out.set(name, figure(value));
      } catch (e) {
        // a figure that does not exist for this value, such as a return on no capital
        if (!(e instanceof RangeError)) throw e;
      }
    }
    return out;
  };
}

const text: Enc<string> = (value) => value;
const flag: Enc<boolean> = (value) => value;
/** An int or a long. */
const int: Enc<number> = (value) => new Num(String(value));
const double: Enc<number> = (value) => new Num(doubleText(value));
const decimal: Enc<Dec> = (value) => new Num(decText(value));

/** `Optional`: the value, or null. */
const optional = <T>(encode: Enc<T>): Enc<T | null> => (value) => value == null ? null : encode(value);

const list = <T>(encode: Enc<T>): Enc<readonly T[]> => (items) => items.map(encode);

/** A map by the text of its keys (Gson writes a key as `String.valueOf`). */
const mapOf = <K, V>(key: (key: K) => string, encode: Enc<V>): Enc<ReadonlyMap<K, V>> => (entries) => {
  const out: Tree = new Map();
  for (const [name, value] of entries) out.set(key(name), encode(value));
  return out;
};

const identifiers: Enc<Readonly<Record<string, string>>> = (value) =>
  new Map(Object.entries(value).map(([name, item]) => [name, item]));

/** A key that is a name. */
const nameKey = (key: string) => key;

/** The text of a number that Java holds as an int: a count key of a map. */
const intKey = (key: number) => String(key);

/** An amount in minor units: its currency and its amount in major units. */
const moneyOf: Enc<Money> = (value) =>
  new Map<string, Out>([
    ["currency", value.currencyCode],
    ["amount", major({ unscaled: BigInt(value.amount), scale: 0 }, value.currencyCode)],
  ]);

const identifier: Enc<Identifier> = record<Identifier>({ namespace: text, value: text });

const period: Enc<Period> = record<Period>({ kind: text, opening: text, closing: text, available: flag });

/** A `Duration` of the page data: ISO text. */
const duration: Enc<number> = (seconds) => durationText(seconds);

/** A `LocalDateTime` that Gson writes by its fields: the date and the time of day. */
const localDateTime: Enc<LocalDateTime> = (value) => {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/.exec(value);
  if (match == null) throw new RangeError(`not a local date-time: ${value}`);
  return new Map<string, Out>([
    ["date", match[1]],
    [
      "time",
      new Map<string, Out>([
        ["hour", new Num(String(Number(match[2])))],
        ["minute", new Num(String(Number(match[3])))],
        ["second", new Num(String(Number(match[4] ?? 0)))],
        ["nano", new Num(String(Number((match[5] ?? "").padEnd(9, "0") || 0)))],
      ]),
    ],
  ]);
};

// performance

const breakdown: Enc<PerformanceBreakdown> = record<PerformanceBreakdown>({
  openingValue: decimal,
  unrealizedCapitalGains: decimal,
  realizedCapitalGains: decimal,
  income: decimal,
  fees: decimal,
  taxes: decimal,
  currencyGains: decimal,
  netDeposits: decimal,
  closingValue: decimal,
}, { performanceChange: (b) => decimal(performanceChange(b)) });

const performance: Enc<Performance> = record<Performance>({
  openingDate: text,
  closingDate: text,
  reportingCurrency: text,
  ttwror: optional(decimal),
  irr: optional(decimal),
  breakdown,
});

const instrumentPerformance: Enc<InstrumentPerformance> = record<InstrumentPerformance>({
  uuid: text,
  name: text,
  currencyCode: text,
  valuation: optional(record<InstrumentValuation>({
    shares: decimal,
    openingValue: decimal,
    closingValue: decimal,
    periodCostBasis: decimal,
  })),
  gains: optional(record<InstrumentGains>({
    realizedCapitalGains: decimal,
    realizedCurrencyComponent: decimal,
    unrealizedCapitalGains: decimal,
    unrealizedCurrencyComponent: decimal,
  })),
  income: optional(record<InstrumentIncome>({ dividends: decimal, dividendCount: int, lastDividend: optional(text) })),
  expenses: optional(
    record<InstrumentExpenses>({ fees: decimal, taxes: decimal }, { costs: (e) => decimal(costs(e)) }),
  ),
  moneyWeighted: optional(record<InstrumentMoneyWeighted>({ irr: optional(decimal) })),
  timeWeighted: optional(
    record<InstrumentTimeWeighted>({ ttwror: optional(decimal), ttwrorAnnualized: optional(decimal) }),
  ),
  risk: optional(record<InstrumentRisk>({
    volatility: optional(decimal),
    semiVolatility: optional(decimal),
    maxDrawdown: optional(decimal),
    longestDrawdownDays: int,
  })),
});

const lotWindow: Enc<LotWindow> = record<LotWindow>({
  instrumentUuid: text,
  start: text,
  end: text,
  startedInPeriod: flag,
  open: flag,
  shares: decimal,
  capital: optional(decimal),
  exclusion: optional(text),
}, { days: (lot) => int(lotDays(lot)) });

const trade: Enc<Trade> = record<Trade>({
  status: text,
  direction: text,
  instrumentUuid: text,
  instrumentName: text,
  start: localDateTime,
  end: optional(localDateTime),
  shares: decimal,
  entryValue: optional(decimal),
  exitValue: optional(decimal),
  profitLoss: optional(decimal),
  returnRate: optional(decimal),
  holdingPeriodDays: int,
});

const instrumentResult: Enc<InstrumentResult> = record<InstrumentResult>({
  performance: instrumentPerformance,
  kind: text,
  contribution: decimal,
  currencyPart: decimal,
  annualizedReturn: optional(decimal),
  holdingWindow: optional(
    record<HoldingWindow>({ start: text, end: text }, { days: (w) => int(holdingDays(w)) }),
  ),
  shortHolding: flag,
  incomplete: flag,
  lots: list(lotWindow),
  trades: list(trade),
});

const periodResult: Enc<PeriodResult> = record<PeriodResult>({
  period,
  performance,
  instruments: list(instrumentResult),
  performanceChange: decimal,
  cashAndOther: decimal,
  kinds: list(record<KindTotal>({ kind: text, contribution: decimal, currencyPart: decimal, instruments: int })),
}, { instrumentContributions: (r) => decimal(instrumentContributions(r)) });

const taxItem = record<TaxItem>({ taxes: decimal, base: decimal, unrealized: decimal });

const beforeTax: Enc<BeforeTax> = record<BeforeTax>({
  beforeTax: decimal,
  earned: decimal,
  capital: decimal,
  comparedWeight: decimal,
  totalWeight: decimal,
  taxesPaid: decimal,
  unrealized: decimal,
  items: list(taxItem),
  leftOut: mapOf<string, number>(nameKey, int),
}, {
  difference: (b) => decimal(difference(b)),
  portfolioReturn: (b) => decimal(returnOn(b, portfolioReturn)),
  benchmarkReturn: (b) => decimal(returnOn(b, benchmarkReturn)),
  coverage: (b) => decimal(coverage(b)),
});

/** A return on the compared capital; a RangeError (the ArithmeticException of the division) on no capital. */
function returnOn(b: BeforeTax, figure: (b: BeforeTax) => Dec): Dec {
  if (b.capital.isZero()) throw new RangeError("Division by zero");
  return figure(b);
}

const periodBenchmark: Enc<PeriodBenchmark> = record<PeriodBenchmark>({
  period,
  portfolioReturn: optional(decimal),
  benchmarkReturn: optional(decimal),
  excess: optional(decimal),
  instruments: list(record<InstrumentBenchmark>({
    uuid: text,
    benchmarkReturn: optional(decimal),
    excessReturn: optional(decimal),
    moneyExcess: optional(decimal),
    partial: flag,
    beforeTax: decimal,
    earned: decimal,
    capital: decimal,
    taxes: decimal,
    unrealized: decimal,
    taxBase: decimal,
  })),
  beforeTax: optional(beforeTax),
  portfolioBeforeTax: optional(decimal),
});

const openLot: Enc<OpenLotBenchmark> = record<OpenLotBenchmark>({
  instrumentUuid: text,
  instrumentName: text,
  start: text,
  shares: decimal,
  entryValue: decimal,
  currentValue: decimal,
  lotReturn: decimal,
  benchmarkReturn: optional(decimal),
  excessReturn: optional(decimal),
  moneyDifference: optional(decimal),
  shortHolding: flag,
});

const taxRate: Enc<TaxRate> = record<TaxRate>({ rate: decimal, set: flag, name: optional(text) });

const growthPoint: Enc<GrowthPoint> = record<GrowthPoint>({
  date: text,
  portfolio: double,
  benchmark: double,
  gold: optional(double),
});

const stretch: Enc<Stretch> = record<Stretch>({
  kind: text,
  opening: text,
  closing: text,
  difference: decimal,
  partial: flag,
});

const performanceInput: Enc<PerformanceInput> = record<PerformanceInput>({
  state: text,
  failure: optional(text),
  reportingCurrency: text,
  periods: list(period),
  results: list(periodResult),
  benchmarkState: text,
  benchmarkLastPriceDate: optional(text),
  benchmarks: list(periodBenchmark),
  openLots: list(openLot),
  tradeWarnings: int,
  benchmarkId: optional(text),
  benchmarkName: optional(text),
  taxRate: optional(taxRate),
  gold: optional(record<Gold>({
    id: text,
    name: optional(text),
    state: text,
    lastPriceDate: optional(text),
    comparisons: list(periodBenchmark),
  })),
  growth: list(record<Growth>({ kind: text, points: list(growthPoint) })),
  valuationDate: optional(text),
  comparisonStart: optional(text),
  trackingError: optional(double),
  stretches: list(record<PeriodStretches>({ kind: text, stretches: list(stretch) })),
}, { instrumentCount: (input) => int(instrumentCount(input)) });

// the periods of the page

const reading: Enc<Reading> = record<Reading>({ difference: decimal, swing: decimal, level: text }, {
  swings: (r) => double(swings(r)),
});

const driver = record<Driver>({ name: text, amount: decimal });

const compare: Enc<Compare> = record<Compare>({
  portfolio: optional(decimal),
  benchmark: optional(decimal),
  excess: optional(decimal),
  beforeTax: optional(beforeTax),
  ttwror: optional(decimal),
  irr: optional(decimal),
  drivers: record<Drivers>({ againstBenchmark: flag, drags: list(driver), lifts: list(driver) }),
  gold: optional(beforeTax),
  growth: list(growthPoint),
  reading: optional(reading),
  stretches: optional(list(stretch)),
});

const factsMoney: Enc<FactsMoney> = record<FactsMoney>({
  difference: decimal,
  portfolioReturn: decimal,
  benchmarkReturn: decimal,
  points: decimal,
  coverage: decimal,
  afterTax: optional(record<FactsAfterTax>({
    portfolio: decimal,
    benchmark: decimal,
    capital: decimal,
    difference: decimal,
    portfolioReturn: decimal,
    benchmarkReturn: decimal,
    points: decimal,
    wholeHistory: flag,
  })),
});

const factsPeriod: Enc<FactsPeriod> = record<FactsPeriod>({
  kind: text,
  label: text,
  compare,
  beforeTax: optional(factsMoney),
  gold: optional(factsMoney),
  valueChange: optional(decimal),
  kinds: list(record<KindExcess>({ kind: text, moneyExcess: decimal, complete: flag })),
});

// signals

/** The name of the record class of a subject: Gson's reflection adds it as `type`. */
const SUBJECT_TYPES = {
  instrument: "InstrumentSubject",
  fundPair: "FundPairSubject",
  company: "CompanySubject",
  lot: "LotSubject",
} as const;

const subjectEncoders = {
  instrument: record<Extract<Subject, { type: "instrument" }>>({ type: SKIP, uuid: text, name: text }),
  fundPair: record<Extract<Subject, { type: "fundPair" }>>({
    type: SKIP,
    firstUuid: text,
    firstName: text,
    secondUuid: text,
    secondName: text,
  }),
  company: record<Extract<Subject, { type: "company" }>>({ type: SKIP, identity: identifier, label: text }),
  lot: record<Extract<Subject, { type: "lot" }>>({
    type: SKIP,
    instrumentUuid: text,
    instrumentName: text,
    start: text,
    shares: decimal,
  }),
} as const;

const subject: Enc<Subject> = (value) => {
  const out = (subjectEncoders[value.type] as Enc<Subject>)(value) as Tree;
  out.set("type", SUBJECT_TYPES[value.type]);
  return out;
};

const signal: Enc<Signal> = record<Signal>({
  kind: text,
  subject,
  measures: list(record<Measure>({
    metric: text,
    value: decimal,
    period: optional(text),
    window: optional(record<SignalWindow>({ start: text, end: text })),
    label: optional(text),
  })),
  threshold: decimal,
  ordering: decimal,
});

const signals: Enc<SignalsResult> = record<SignalsResult>({
  kinds: list(
    record<KindResult>({ kind: text, reason: optional(text), signals: list(signal) }, {
      count: (kind) => int(signalCount(kind)),
    }),
  ),
  leftOut: mapOf<string, number>(nameKey, int),
});

// strategy

const lot: Enc<Lot> = record<Lot>({
  uuid: text,
  name: text,
  start: text,
  shares: decimal,
  entry: decimal,
  current: decimal,
}, { gain: (l) => decimal(lotGain(l)) });

const betRow: Enc<BetRow> = record<BetRow>({
  key: text,
  label: text,
  core: flag,
  members: list(record<Member>({ name: text, overlap: optional(decimal) })),
  share: decimal,
  firstHeld: text,
  moneyExcess: decimal,
  perYear: optional(decimal),
  sold: flag,
  verdict: optional(record<Verdict>({ kind: text, months: int, yearsNeeded: optional(double) })),
});

const scoreboard: Enc<Scoreboard> = record<Scoreboard>({
  period,
  rows: list(betRow),
  total: betRow,
  betShare: decimal,
  betExcess: decimal,
  coreExcess: decimal,
  uncompared: list(text),
  benchmarkMissing: flag,
  coreNamed: flag,
  coverage: decimal,
  leftOut: mapOf<string, number>(nameKey, int),
});

const strategy: Enc<StrategyResult> = record<StrategyResult>({
  cost: record<Cost>({
    fees: decimal,
    taxes: decimal,
    running: decimal,
    total: decimal,
    share: decimal,
    unknownTer: list(text),
    years: double,
    funds: optional(record<FundFees>({ portfolio: decimal, benchmark: decimal, unknown: list(text) })),
    ters: list(record<Ter>({ uuid: text, name: text, ter: decimal })),
  }),
  evidence: record<Evidence>({
    years: list(
      record<Year>({ year: int, portfolio: decimal, benchmark: decimal }, { excess: (y) => decimal(yearExcess(y)) }),
    ),
    months: int,
    risk: optional(record<Risk>({
      months: int,
      meanExcess: double,
      trackingError: double,
      informationRatio: optional(double),
      beta: double,
      alpha: double,
      exposure: double,
      yearsNeeded: optional(double),
      residualRisk: double,
      alphaYearsNeeded: optional(double),
    })),
  }),
  chain: optional(record<Chain>({
    beforeCosts: double,
    fees: double,
    running: double,
    beforeTax: double,
    taxes: double,
    afterTax: double,
  })),
  taxStep: optional(record<TaxStep>({ before: decimal, paid: decimal, sale: decimal, benchmark: decimal }, {
    extra: (s) => decimal(taxStepExtra(s)),
    after: (s) => decimal(taxStepAfter(s)),
  })),
  range: optional(
    record<Range>({ low: double, middle: double, high: double, historyYears: int, window: int }),
  ),
  switches: list(record<Switch>({
    uuid: text,
    name: text,
    value: decimal,
    taxNow: decimal,
    costDifference: optional(decimal),
    breakEven: mapOf<number, Dec>(intKey, decimal),
  })),
  sales: list(record<Sale>({
    uuid: text,
    name: text,
    lots: list(lot),
    gain: decimal,
    tax: decimal,
    offsets: list(lot),
  })),
  drags: list(record<Drag>({
    uuid: text,
    name: text,
    yearly: decimal,
    byHorizon: mapOf<number, readonly Dec[]>(intKey, list(decimal)),
  })),
  bets: optional(scoreboard),
});

const limits: Enc<Limits> = record<Limits>({
  drawdown: optional(decimal),
  trackingError: optional(decimal),
  company: optional(decimal),
});

const leader: Enc<LeaderCompany> = record<LeaderCompany>({ name: text, share: decimal });

// the data status

const fundRef: Enc<FundRef> = record<FundRef>({
  account: record({ providerId: text, accountId: text }),
  fund: record({ label: text, identifiers }),
});

const fundStatus: Enc<FundStatus> = record<FundStatus>({
  fundLabel: text,
  providerAccountText: SKIP,
  retrieval: optional(text),
  retrievalText: SKIP,
  providerRefreshedAt: optional(text),
  providerRefreshedText: SKIP,
  holdingsEffectiveDate: optional(text),
  holdingsText: SKIP,
  freshness: optional(text),
  age: optional(duration),
  freshnessText: SKIP,
  sourceDataText: SKIP,
  denominatorText: SKIP,
  latestAttempt: optional(text),
  attemptText: SKIP,
  retryAfter: optional(text),
  retryText: SKIP,
  refreshPending: flag,
  reference: fundRef,
  health: text,
  retrievedDateText: SKIP,
  kind: text,
  statusText: SKIP,
  explanation: optional(text),
  usableData: flag,
  nettingText: SKIP,
  netCashText: SKIP,
});

const dataStatus: Enc<DataStatus> = record<DataStatus>({
  mode: text,
  modeText: SKIP,
  reason: text,
  reasonText: SKIP,
  limitationText: SKIP,
  funds: list(fundStatus),
  canShowWithoutUploadOrMapping: flag,
});

// the look-through rows

/** `String.valueOf` of a part of a row key, as Java prints a string, a number, a list or a map. */
function partText(part: RowPart, top: boolean): string {
  if (typeof part === "string" || typeof part === "number") return String(part);
  if (Array.isArray(part)) return `[${(part as readonly RowPart[]).map((item) => partText(item, false)).join(", ")}]`;
  const record = part as { readonly [name: string]: string };
  const names = Object.keys(record);
  if (top && names.length === 2 && names.includes("namespace") && names.includes("value")) {
    return `${record["namespace"]}:${record["value"]}`;
  }
  return `{${names.map((name) => `${name}=${record[name]}`).join(", ")}}`;
}

/** A row's key as one string, such as `COMPANY|ISIN:XS0000000038`. */
export const keyText = (key: RowKey): string => key.parts.map((part) => partText(part, true)).join("|");

const rowKey: Enc<RowKey> = (value) => keyText(value);

const contributionRow: Enc<ContributionRow> = record<ContributionRow>({
  key: rowKey,
  kind: SKIP,
  label: text,
  origin: text,
  path: text,
  sourceText: SKIP,
  direct: flag,
  value: decimal,
  share: optional(decimal),
  shareText: SKIP,
});

const companyRow: Enc<CompanyRow> = record<CompanyRow>({
  key: rowKey,
  kind: SKIP,
  label: text,
  direct: decimal,
  indirect: decimal,
  total: decimal,
  share: optional(decimal),
  shareText: SKIP,
  contributions: list(contributionRow),
  detail: optional(text),
});

const detailRow: Enc<DetailRow> = record<DetailRow>({
  key: rowKey,
  kind: SKIP,
  label: text,
  sourceText: SKIP,
  note: SKIP,
  direct: flag,
  value: decimal,
  share: optional(decimal),
  shareText: SKIP,
});

const categoryRow: Enc<CategoryRow> = record<CategoryRow>({
  key: rowKey,
  kind: SKIP,
  category: text,
  label: text,
  value: decimal,
  share: optional(decimal),
  shareText: SKIP,
  details: list(detailRow),
});

const excludedRow: Enc<ExcludedRow> = record<ExcludedRow>({
  key: rowKey,
  kind: SKIP,
  label: text,
  exclusion: text,
  reasonText: SKIP,
});

const groupRow: Enc<GroupRow> = record<GroupRow>({
  key: rowKey,
  kind: SKIP,
  grouping: text,
  groupKind: text,
  label: text,
  count: int,
  direct: decimal,
  indirect: decimal,
  total: decimal,
  share: optional(decimal),
  shareText: SKIP,
  companies: list(companyRow),
});

const row: Enc<Row> = (value) => {
  switch (value.kind) {
    case "COMPANY":
      return companyRow(value);
    case "CONTRIBUTION":
      return contributionRow(value);
    case "CATEGORY":
      return categoryRow(value);
    case "DETAIL":
      return detailRow(value);
    case "EXCLUDED":
      return excludedRow(value);
    case "GROUP":
      return groupRow(value);
  }
};

const summary: Enc<Summary> = record<Summary>({
  asOfText: SKIP,
  valueText: SKIP,
  resolvedShare: optional(decimal),
  resolvedText: SKIP,
  topTenShare: optional(decimal),
  topTenText: SKIP,
  decomposedFunds: int,
  heldFunds: int,
  fundsText: SKIP,
  needsCompositions: flag,
  attention: flag,
  indicatorText: SKIP,
  largest: optional(record({ name: text, share: decimal, shareText: SKIP })),
  effective: optional(record({ value: decimal, companies: int, text: SKIP, tooltip: SKIP })),
  largestDominant: flag,
  valuationProblem: flag,
  unresolvedValue: decimal,
  unresolvedText: SKIP,
});

const segment: Enc<Segment> = record<Segment>({
  kind: text,
  label: text,
  value: decimal,
  valueText: SKIP,
  fraction: decimal,
  shareText: SKIP,
  nonzero: flag,
});

/** A set has no order of its own: its items in the order of their JSON text, so equal data is equal text. */
const setOf = <T>(encode: Enc<T>): Enc<ReadonlySet<T>> => (items) =>
  [...items].map(encode).sort((a, b) => {
    const left = compact(a);
    const right = compact(b);
    return left < right ? -1 : left > right ? 1 : 0;
  });

const viewModel: Enc<ViewModel> = record<ViewModel>({
  valuationDate: text,
  currencyCode: text,
  scopeText: SKIP,
  denominator: optional(moneyOf),
  denominatorText: SKIP,
  completeness: text,
  completenessText: SKIP,
  unverifiedNotice: SKIP,
  empty: flag,
  rows: list(row),
  summary,
  coverage: optional(record({ segments: list(segment) })),
  decomposedShares: SKIP,
  // the identifiers of an instrument, as the text of `identifiersKey`
  directlyClassified: (keys) =>
    setOf<string>((key) =>
      new Map((JSON.parse(key) as [string, string][]).map(([name, value]) => [name, value] as [string, Out]))
    )(keys),
  grouping: text,
  assumedCompanies: optional(text),
});

// ---------------------------------------------------------------------------------------------------------------------
// the tree

/** The compact JSON text of a tree: `JsonElement.toString`. */
export function compact(value: Out): string {
  if (value === null) return "null";
  if (typeof value === "string") return quote(value);
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number" || typeof value === "bigint") return String(value);
  if (value instanceof Num) return value.text;
  if (value instanceof Map) {
    return `{${[...value].map(([name, member]) => `${quote(name)}:${compact(member)}`).join(",")}}`;
  }
  return `[${value.map(compact).join(",")}]`;
}

/** The same tree with the keys of every object in alphabetical order, so that equal data is equal text. */
export function sorted(value: Out): Out {
  if (value instanceof Map) {
    return new Map(
      [...value].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([name, member]) => [name, sorted(member)]),
    );
  }
  if (Array.isArray(value)) return value.map(sorted);
  return value;
}

const AMOUNTS = new Set(["direct", "indirect", "total", "value"]);

/** Look-through amounts are kept in minor units; the page data has every amount in major units. */
function toMajor(element: Out, currencyCode: string): void {
  if (Array.isArray(element)) {
    for (const item of element) toMajor(item, currencyCode);
  } else if (element instanceof Map) {
    for (const [name, value] of element) {
      if (AMOUNTS.has(name) && value instanceof Num) element.set(name, major(scaledOfText(value.text), currencyCode));
      else toMajor(value, currencyCode);
    }
  }
}

const asTree = (value: Out | undefined): Tree => value as Tree;

/** Keeps a row's facts once: a contribution names its source, not the company again, and a group lists its companies by key with their part in the group; the company grouping holds their names and sources. */
function compactRow(row: Tree, companiesByKey: boolean): void {
  if (row.has("contributions")) {
    for (const contribution of row.get("contributions") as Out[]) {
      const item = asTree(contribution);
      item.delete("key");
      item.delete("label");
      if (item.has("path") && item.get("path") === item.get("origin")) item.delete("path");
    }
  }
  if (companiesByKey && row.has("companies")) {
    for (const company of row.get("companies") as Out[]) {
      asTree(company).delete("contributions");
      asTree(company).delete("label");
    }
  }
}

const presenter = new LookThroughViewPresenter();

/**
 * Each held company's weight in the benchmark, as `benchmarkShare` on its company row: zero when the benchmark does not
 * hold it, null on every row without a benchmark look-through (change add-new-page-own-view, D1). Only held companies
 * get a weight, so the benchmark's constituents never reach the page data.
 */
function benchmarkShares(input: PageInput, company: Tree): void {
  const weights = new Map<string, Out>();
  if (input.benchmark != null) {
    for (const item of presenter.present(input.benchmark, "COMPANY", input.attributes).rows) {
      if (item.kind === "COMPANY") {
        weights.set(keyText(item.key), item.share == null ? new Num("0") : decimal(item.share));
      }
    }
  }
  for (const element of company.get("rows") as Out[]) {
    const item = asTree(element);
    if (item.has("category")) continue;
    item.set("benchmarkShare", input.benchmark == null ? null : weights.get(item.get("key") as string) ?? new Num("0"));
  }
}

/**
 * What a person may know a company by, as `isins`, `symbols` and `wkns` on its company row (since 1.6.0, change
 * add-company-search, D1): the identifiers of every instrument that counts for it, inside funds and held directly.
 * Sorted, without repeats, empty where nothing is known. Everything comes from what the run already holds.
 */
function searchIdentifiers(input: PageInput, company: Tree): void {
  const byKey = new Map(input.result.companies.map((item) => [keyText(companyKey(item.identity)), item]));
  for (const element of company.get("rows") as Out[]) {
    const item = asTree(element);
    const found = byKey.get(item.get("key") as string);
    if (found == null) continue;
    const known = { isins: new Set<string>(), symbols: new Set<string>(), wkns: new Set<string>() };
    const add = (set: Set<string>, value: string | undefined) => {
      if (value != null && value.trim() !== "") set.add(value.trim());
    };
    for (const listing of found.listings) if (listing.namespace === ISIN) add(known.isins, listing.value);
    for (const contribution of found.contributions) {
      add(known.isins, contribution.instrument.identifiers[ISIN]);
      add(known.symbols, contribution.instrument.identifiers[SYMBOL]);
      if (!isDirect(contribution)) continue;
      const held = contribution.origin.security.identifiers;
      add(known.isins, held[ISIN]);
      add(known.symbols, held[TICKER]);
      add(known.wkns, held[WKN]);
    }
    for (const [name, values] of Object.entries(known)) item.set(name, [...values].sort());
  }
}

/** The benchmark's split by line of business and by country, over the constituents whose attributes Lens knows, with that known share; null without a benchmark look-through. Aggregates only, never a constituent. */
function benchmarkMix(input: PageInput): Out {
  if (input.benchmark == null) return null;
  const mix: Tree = new Map();
  let known = new DecimalClass(0);
  for (const grouping of ["SECTOR", "COUNTRY"] as const) {
    const groups: Out[] = [];
    let sum = new DecimalClass(0);
    for (const item of presenter.present(input.benchmark, grouping, input.attributes).rows) {
      if (item.kind === "GROUP" && item.groupKind === "REGULAR") {
        const share = item.share ?? new DecimalClass(0);
        groups.push(
          new Map<string, Out>([["key", keyText(item.key)], ["label", item.label], ["share", decimal(share)]]),
        );
        sum = sum.plus(share);
      }
    }
    mix.set(grouping, groups);
    if (grouping === "SECTOR") known = sum;
  }
  mix.set("known", decimal(known));
  return mix;
}

function runOf(input: PageInput): Tree {
  const progress = record<Progress>({ loaded: int, total: int, state: text, retryAt: optional(text) });
  return new Map<string, Out>([
    ["version", input.version],
    ["zone", input.zone],
    ["file", input.fileLabel],
    ["providerData", input.provider],
    ["banner", input.banner],
    ["accountCash", moneyOf(input.accountCash)],
    ["unsupportedHoldingTypes", [...input.unsupportedHoldingTypes]],
    ["pendingLookups", int(input.pendingLookups)],
    // how many companies with an ISIN have company data, and why the rest is missing
    ["companyData", progress(input.attributes.progress)],
    ["nextAttempt", input.nextAttempt],
    ["budget", input.budget == null ? null : budgetOf(input.budget)],
  ]);
}

function budgetOf(usage: Usage): Out {
  return new Map<string, Out>([
    ["used", int(usage.used)],
    ["capacity", int(usage.capacity)],
    ["window", durationText(usage.windowSeconds)],
    ["oldestExpiresAt", usage.oldestExpiresAt],
  ]);
}

/** The benchmark and gold by role, ISIN and name, so that a page never has to show a bare role. */
function comparisonsOf(performanceInput: PerformanceInput): Out[] {
  const out: Out[] = [];
  if (performanceInput.benchmarkId != null) {
    out.push(
      new Map<string, Out>([
        ["role", "benchmark"],
        ["isin", performanceInput.benchmarkId],
        ["name", performanceInput.benchmarkName],
        ["returnKind", "price"],
        ["state", performanceInput.benchmarkState],
        ["lastPriceDate", performanceInput.benchmarkLastPriceDate],
      ]),
    );
  }
  const gold = performanceInput.gold;
  if (gold != null) {
    out.push(
      new Map<string, Out>([
        ["role", "gold"],
        ["isin", gold.id],
        ["name", gold.name],
        ["returnKind", "price"],
        ["state", gold.state],
        ["lastPriceDate", gold.lastPriceDate],
      ]),
    );
  }
  return out;
}

/** The look-through rows of every grouping, from the same presenter the page uses. */
function lookThroughOf(input: PageInput): Tree {
  const out: Tree = new Map();
  for (const grouping of GROUPINGS) {
    const presented = presenter.present(input.result, grouping, input.attributes);
    const model = viewModel(presented) as Tree;
    toMajor(model.get("rows") ?? null, presented.currencyCode);
    toMajor(model.get("summary") ?? null, presented.currencyCode);
    toMajor(model.get("coverage") ?? null, presented.currencyCode);
    for (const item of model.get("rows") as Out[]) compactRow(asTree(item), grouping !== "COMPANY");
    if (grouping === "COMPANY") {
      benchmarkShares(input, model);
      searchIdentifiers(input, model);
    }
    out.set(grouping, model);
  }
  return out;
}

/** The held funds as the page's fund table lists them, largest first: value, share of the portfolio, companies reached and the looked-through fraction of the fund. */
function fundsOf(input: PageInput, company: ViewModel): Out[] {
  const statuses = listed(input.dataStatus, company.directlyClassified);
  const fractions = decomposedFractions(input.result);
  const denominator = company.denominator != null && company.denominator.amount > 0
    ? new DecimalClass(company.denominator.amount)
    : null;
  const out: Out[] = [];
  for (const item of fundRows(input.result, company, statuses)) {
    const ids = item.status.reference.fund.identifiers;
    const value = item.value!;
    const share = denominator == null ? null : value.div(denominator).toDecimalPlaces(6, DecimalClass.ROUND_HALF_UP);
    const looked = fractions.get(identifiersKey(ids));
    out.push(
      new Map<string, Out>([
        ["name", item.status.fundLabel],
        ["identifiers", identifiers(ids)],
        ["value", major({ unscaled: BigInt(value.toFixed(0)), scale: 0 }, company.currencyCode)],
        ["share", share == null ? null : decimal(share)],
        ["companies", item.status.usableData ? int(item.companies) : null],
        ["lookedThrough", item.status.usableData && looked != null ? decimal(looked) : null],
      ]),
    );
  }
  return out;
}

function overlapOf(overlap: FundOverlap, currencyCode: string): Tree {
  const funds: Out[] = overlap.funds.map((fund) =>
    new Map<string, Out>([
      ["name", fund.name],
      ["identifiers", identifiers(fund.security.identifiers)],
      ["value", major({ unscaled: BigInt(fund.value.toFixed(0)), scale: 0 }, currencyCode)],
    ])
  );
  const pairs: Out[] = [];
  for (let first = 0; first < overlap.funds.length; first++) {
    for (let second = first + 1; second < overlap.funds.length; second++) {
      const pair = overlap.pair(first, second);
      if (pair == null) continue;
      pairs.push(
        new Map<string, Out>([
          ["first", int(first)],
          ["second", int(second)],
          ["overlap", decimal(pair.overlap)],
          ["sharedCount", int(sharedCount(pair))],
          [
            "topShared",
            pair.shared.slice(0, SHARED_COMPANIES).map((shared) =>
              new Map<string, Out>([
                ["identity", identifier(shared.identity)],
                ["label", shared.label],
                ["firstWeight", decimal(shared.firstWeight)],
                ["secondWeight", decimal(shared.secondWeight)],
                ["overlap", decimal(shared.overlap)],
              ])
            ),
          ],
        ]),
      );
    }
  }
  return new Map<string, Out>([
    ["funds", funds],
    ["excluded", overlap.excluded.map((held) => held.name)],
    ["pairs", pairs],
  ]);
}

const pricePoint: Enc<PricePoint> = record<PricePoint>({ date: text, price: double });

/** A held position for the plan (since 1.5.0, change add-action-plan). */
const position: Enc<Position> = record<Position>({
  uuid: text,
  name: text,
  isin: optional(text),
  symbol: optional(text),
  wkn: optional(text),
  shares: decimal,
  value: decimal,
  price: double,
  quote: optional(record<Price>({ value: decimal, currency: text, date: optional(text) })),
  history: list(pricePoint),
  high: optional(pricePoint),
});

/** The figures of the "Today" view (since 1.7.0, change add-today-view). */
const today: Enc<Today> = record<Today>({
  date: text,
  value: decimal,
  lastPriceDay: optional(text),
  firstTrade: optional(text),
  periods: list(
    record<TodayPeriod>({ kind: text, opening: text, gain: decimal, openingValue: decimal, added: decimal }),
  ),
  parts: optional(record<GainParts>({ held: decimal, sold: decimal, dividends: decimal, costs: decimal })),
  yearly: record<YearlyReturn>({ rate: optional(double), missing: optional(text) }),
  series: list(record<ValuePoint>({ date: text, value: decimal, putIn: optional(decimal) })),
  holdings: list(record<TodayHolding>({
    uuid: text,
    change: optional(decimal),
    changeBase: optional(decimal),
    gain: optional(decimal),
    cost: optional(decimal),
  })),
});

/** The page data of one page, as a tree. */
export function of(input: PageInput): Tree {
  const root: Tree = new Map();
  root.set("schemaVersion", SCHEMA_VERSION);
  root.set("generatedAt", input.generatedAt);
  root.set("run", runOf(input));
  root.set("comparisons", comparisonsOf(input.performance));
  root.set("performance", performanceInput(input.performance));
  root.set("periods", list(factsPeriod)(pageFacts(input)));
  const company = presenter.present(input.result, "COMPANY", input.attributes);
  root.set("lookThrough", lookThroughOf(input));
  root.set("funds", fundsOf(input, company));
  root.set("overlap", overlapOf(input.overlap, company.currencyCode));
  root.set("signals", signals(input.signals));
  root.set("signalCount", int(signalsOf(input.signals).length));
  root.set("strategy", optional(strategy)(input.strategy));
  root.set("riskLimits", limits(input.limits));
  root.set("benchmarkLeader", optional(leader)(input.benchmarkLeader));
  root.set("benchmarkMix", benchmarkMix(input));
  root.set("dataStatus", dataStatus(input.dataStatus));
  root.set("positions", list(position)(input.positions ?? []));
  root.set("today", optional(today)(input.today ?? null));
  return root;
}

/** The page data as text, the same for the same input. */
export function json(input: PageInput): string {
  return compact(sorted(of(input))) + "\n";
}

/** The template of the new page with the page data in its slot; an IoError where it has no slot. */
export function nextPage(template: string, data: string): string {
  const at = template.indexOf(SLOT);
  if (at < 0) throw new IoError("the new page has no slot for the page data");
  // "</" would end the script element early
  const escaped = data.trim().replaceAll("</", "<\\/");
  return template.substring(0, at) + '<script type="application/json" id="lens-data">' + escaped + "</script>" +
    template.substring(at + SLOT.length);
}

/**
 * Writes the page data and, when this build has the new page (`template`, the text of its template; null without it),
 * the new page with the page data inside as `MAIN_PAGE`, each replaced atomically, and removes a leftover
 * `PREVIEW_PAGE`. Returns whether the new page was written; without it the caller writes the classic page as
 * `MAIN_PAGE`.
 */
export function write(outputDir: string, input: PageInput, template: string | null): boolean {
  const data = json(input);
  const encoder = new TextEncoder();
  AtomicFiles.write(join(outputDir, FILE), encoder.encode(data));
  try {
    Deno.removeSync(join(outputDir, PREVIEW_PAGE));
  } catch (e) {
    if (!(e instanceof Deno.errors.NotFound)) throw new IoError(basename(PREVIEW_PAGE));
  }
  if (template == null) return false;
  AtomicFiles.write(join(outputDir, MAIN_PAGE), encoder.encode(nextPage(template, data)));
  return true;
}
