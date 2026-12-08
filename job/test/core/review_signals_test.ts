// Port of ReviewSignalsTest: signal rules on synthetic figures; names, uuids and amounts are invented.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { BenchmarkPrices } from "../../src/core/benchmark_prices.ts";
import type { InstrumentBenchmark, PeriodBenchmark } from "../../src/core/benchmark_comparison.ts";
import { type Constituent, type FundComposition, providerAccount } from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { minusYears, plusDays, plusMonths, plusYears } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import { FundOverlap } from "../../src/core/fund_overlap.ts";
import type { HeldInstrument } from "../../src/core/held_instrument.ts";
import {
  identifier,
  instrumentEvidence,
  type InstrumentResolution,
  provenance as provenanceOf,
} from "../../src/core/instrument_evidence.ts";
import type { AssetType } from "../../src/core/instrument_kind.ts";
import { resolve } from "../../src/core/instrument_resolver.ts";
import { calculate as calculateLookThrough } from "../../src/core/look_through_engine.ts";
import { identifierKey, instrumentKey, type LookThroughResult } from "../../src/core/look_through_result.ts";
import { money } from "../../src/core/money.ts";
import { DECIMAL64 } from "../../src/core/monthly_returns.ts";
import type { InstrumentResult, PeriodResult } from "../../src/core/performance_analysis.ts";
import type { Period, PeriodKind } from "../../src/core/performance_periods.ts";
import {
  anchor,
  type BenchmarkInput,
  count,
  evaluate,
  evaluated,
  type Input,
  type KindResult,
  LEFT_OUT_REASONS,
  type Result,
  signalsOf,
  signalsOfFund,
  signalsOfInstrument,
  signalsOfLot,
  subjectKey,
} from "../../src/core/review_signals.ts";
import { type Position, SecuritiesValuation } from "../../src/core/securities_valuation.ts";
import { kindId, kindThreshold, ruleKey, SIGNAL_KINDS, type SignalKind } from "../../src/core/signal_kind.ts";
import type { Performance, Trade, Trades, TradeWarning } from "../../src/source/pp_model.ts";
import { assertDec } from "../support/decimal.ts";

const VALUATION = "2026-05-20";
const ONE_YEAR = minusYears(VALUATION, 1);
const THREE_YEARS = minusYears(VALUATION, 3);
const FIVE_YEARS = minusYears(VALUATION, 5);

const d = (value: string) => new Dec(value);

const period = (kind: PeriodKind, opening: string): Period => ({ kind, opening, closing: VALUATION, available: true });

const P1 = period("ONE_YEAR", ONE_YEAR);
const P3 = period("THREE_YEARS", THREE_YEARS);
const PS = period("SINCE_FIRST_TRADE", FIVE_YEARS);

/** An instrument in a period; the return and risk are optional. */
class Item {
  end = VALUATION;
  ttwror: string | null = null;
  drawdown: string | null = null;
  closing = "1000";
  fees = "0";
  taxes = "0";
  contribution = "0";
  incomplete = false;
  shortHolding = false;

  constructor(readonly uuid: string, readonly start: string) {}

  ret(value: string): this {
    this.ttwror = value;
    return this;
  }

  dd(value: string): this {
    this.drawdown = value;
    return this;
  }

  withClosing(value: string): this {
    this.closing = value;
    return this;
  }

  costs(fees: string, taxes: string, contribution: string): this {
    this.fees = fees;
    this.taxes = taxes;
    this.contribution = contribution;
    return this;
  }

  flags(incomplete: boolean, shortHolding: boolean): this {
    this.incomplete = incomplete;
    this.shortHolding = shortHolding;
    return this;
  }

  build(): InstrumentResult {
    const performance = {
      uuid: this.uuid,
      name: "Name " + this.uuid,
      currencyCode: "EUR",
      valuation: { shares: d("1"), openingValue: d("0"), closingValue: d(this.closing), periodCostBasis: d("0") },
      gains: null,
      income: null,
      expenses: { fees: d(this.fees), taxes: d(this.taxes) },
      moneyWeighted: null,
      timeWeighted: { ttwror: this.ttwror == null ? null : d(this.ttwror), ttwrorAnnualized: null },
      risk: this.drawdown == null
        ? null
        : { volatility: null, semiVolatility: null, maxDrawdown: d(this.drawdown), longestDrawdownDays: 0 },
    };
    return {
      performance,
      kind: "SHARE",
      contribution: d(this.contribution),
      currencyPart: d("0"),
      annualizedReturn: null,
      holdingWindow: this.incomplete ? null : { start: this.start, end: this.end },
      shortHolding: this.shortHolding,
      incomplete: this.incomplete,
      lots: [],
      trades: [],
    };
  }
}

const item = (uuid: string, start: string) => new Item(uuid, start);

function result(p: Period, portfolioReturn: string | null, ...items: Item[]): PeriodResult {
  const zero = d("0");
  const performance: Performance = {
    openingDate: p.opening,
    closingDate: p.closing,
    reportingCurrency: "EUR",
    ttwror: portfolioReturn == null ? null : d(portfolioReturn),
    irr: null,
    breakdown: {
      openingValue: zero,
      unrealizedCapitalGains: zero,
      realizedCapitalGains: zero,
      income: zero,
      fees: zero,
      taxes: zero,
      currencyGains: zero,
      netDeposits: zero,
      closingValue: zero,
    },
  };
  return {
    period: p,
    performance,
    instruments: items.map((i) => i.build()),
    performanceChange: zero,
    cashAndOther: zero,
    kinds: [],
  };
}

function instrumentExcess(uuid: string, excess: string): InstrumentBenchmark {
  const zero = d("0");
  return {
    uuid,
    benchmarkReturn: null,
    excessReturn: d(excess),
    moneyExcess: null,
    partial: false,
    beforeTax: zero,
    earned: zero,
    capital: zero,
    taxes: zero,
    unrealized: zero,
    taxBase: zero,
  };
}

const excess = (p: Period, uuid: string, value: string): PeriodBenchmark => ({
  period: p,
  portfolioReturn: null,
  benchmarkReturn: null,
  excess: null,
  instruments: [instrumentExcess(uuid, value)],
  beforeTax: null,
  portfolioBeforeTax: null,
});

const prices = (series: Record<string, string>) =>
  new BenchmarkPrices(Object.fromEntries(Object.entries(series).map(([k, v]) => [k, d(v)])), "EUR", "EUR", {});

const open = (uuid: string, start: string, entry: string, exit: string): Trade => ({
  status: "open",
  direction: "long",
  instrumentUuid: uuid,
  instrumentName: "Name " + uuid,
  start: start + "T00:00",
  end: null,
  shares: d("10"),
  entryValue: d(entry),
  exitValue: d(exit),
  profitLoss: null,
  returnRate: null,
  holdingPeriodDays: 0,
});

const shortTrade = (uuid: string, start: string): Trade => ({
  ...open(uuid, start, "0", "0"),
  direction: "short",
  entryValue: null,
  exitValue: null,
});

const trades = (items: Trade[], ...warnings: TradeWarning[]): Trades => ({
  reportingCurrency: "EUR",
  valuationDate: VALUATION,
  items,
  warnings,
});

const SOME_TRADES = trades([open("x", "2021-01-04", "100", "110")]);

const input = (periods: PeriodResult[], benchmark: BenchmarkInput | null, t: Trades): Input => ({
  periods,
  benchmark,
  trades: t,
  securities: null,
  lookThrough: null,
  overlap: null,
});

const benchmark = (...periods: PeriodBenchmark[]): BenchmarkInput => ({ prices: prices({}), periods });

const kind = (r: Result, k: SignalKind): KindResult => r.kinds[SIGNAL_KINDS.indexOf(k)];

const heldInstrument = (name: string): HeldInstrument => ({
  uuid: crypto.randomUUID(),
  name,
  currencyCode: "EUR",
  identifiers: {},
});

// --- 2.1 model ---

Deno.test("ReviewSignalsTest.testEveryKindHasAThresholdAndARuleText", () => {
  const ids = new Set<string>();
  for (const k of SIGNAL_KINDS) {
    assert(kindThreshold(k).gt(0));
    assertFalse(ruleKey(k).trim() === "");
    assert(!ids.has(kindId(k)));
    ids.add(kindId(k));
  }
  assertEquals(SIGNAL_KINDS.map(kindId), [
    "behind-benchmark",
    "behind-portfolio",
    "return-for-risk",
    "fund-duplication",
    "held-via-funds",
    "small-position",
    "lot-at-loss",
    "costs-vs-result",
  ]);
  assertDec(kindThreshold("FUND_DUPLICATION"), "0.5");
  assertDec(kindThreshold("SMALL_POSITION"), "0.005");
});

Deno.test("ReviewSignalsTest.testResultHasEveryKindInOrderAndEveryLeftOutReason", () => {
  const r = evaluate(input([], null, trades([])));
  assertEquals(r.kinds.map((k) => k.kind), [...SIGNAL_KINDS]);
  for (const reason of LEFT_OUT_REASONS) assertEquals(r.leftOut.get(reason), 0);
});

// --- 2.2 exclusions ---

Deno.test("ReviewSignalsTest.testRecentPurchaseWithALossIsLeftOut", () => {
  const lot = open("x", "2026-05-08", "2000", "1700"); // 12 days, down 15 %
  const r = evaluate(input([], null, trades([lot])));
  assertEquals(count(kind(r, "LOT_AT_LOSS")), 0);
  assert(evaluated(kind(r, "LOT_AT_LOSS")));
  assertEquals(r.leftOut.get("RECENT_LOT"), 1);
});

Deno.test("ReviewSignalsTest.testWarnedInstrumentFiresNothingAndIsCounted", () => {
  const warned = item("x", FIVE_YEARS).ret("-0.2").flags(true, false);
  const periods = [result(P1, "0.05", warned), result(P3, "0.2", warned), result(PS, "0.4", warned)];
  const bench = benchmark(excess(P1, "x", "-0.05"), excess(P3, "x", "-0.05"), excess(PS, "x", "-0.05"));
  // the instrument still has a lot in the trades, but PP warned about it
  const t = trades([open("x", "2021-01-04", "2000", "1000")], {
    instrumentUuid: "x",
    instrumentName: "Name x",
    code: "code",
  });
  const r = evaluate(input(periods, bench, t));
  assertEquals(count(kind(r, "BEHIND_BENCHMARK")), 0);
  assertEquals(count(kind(r, "LOT_AT_LOSS")), 0);
  assertEquals(r.leftOut.get("INCOMPLETE_LOT_DATA"), 1);
});

Deno.test("ReviewSignalsTest.testShortHoldingInAPeriodIsLeftOutOnce", () => {
  const recent = item("x", plusDays(VALUATION, -10)).ret("-0.1").flags(false, true);
  const periods = [result(P1, "0.05", recent), result(P3, "0.05", recent)];
  const bench = benchmark(excess(P1, "x", "-0.1"), excess(P3, "x", "-0.1"));
  const r = evaluate(input(periods, bench, SOME_TRADES));
  assertEquals(count(kind(r, "BEHIND_BENCHMARK")), 0);
  assertEquals(r.leftOut.get("SHORT_HOLDING"), 1);
});

Deno.test("ReviewSignalsTest.testShortPositionIsLeftOutOfLotAtLoss", () => {
  const r = evaluate(input([], null, trades([shortTrade("x", "2024-01-02")])));
  assertEquals(count(kind(r, "LOT_AT_LOSS")), 0);
  assertEquals(r.leftOut.get("SHORT_POSITION"), 1);
});

// --- 2.3 behind-benchmark ---

Deno.test("ReviewSignalsTest.testTwoDistinctWindowsBehind", () => {
  const x = item("x", minusYears(VALUATION, 4));
  // held for four years: the 1-year and 3-year windows start at the period openings
  const one = item("x", ONE_YEAR);
  const three = item("x", THREE_YEARS);
  const periods = [result(P1, "0.05", one), result(P3, "0.05", three), result(PS, "0.05", x)];
  const bench = benchmark(excess(P1, "x", "-0.02"), excess(P3, "x", "-0.035"), excess(PS, "x", "0.01"));
  const r = evaluate(input(periods, bench, SOME_TRADES));

  const signals = kind(r, "BEHIND_BENCHMARK").signals;
  assertEquals(signals.length, 1);
  assertEquals(signals[0].measures.length, 2);
  assertEquals(signals[0].measures[0].metric, "EXCESS_RETURN");
  assertEquals(signals[0].measures[0].period, "ONE_YEAR");
  assertEquals(signals[0].measures[0].window, { start: ONE_YEAR, end: VALUATION });
  assertDec(signals[0].threshold, "2");
  assertEquals(signalsOfInstrument(r, "x").length, 1);
});

Deno.test("ReviewSignalsTest.testSameWindowIsCountedOnce", () => {
  const bought = plusMonths(VALUATION, -14);
  const one = item("x", ONE_YEAR);
  const three = item("x", bought);
  const periods = [result(P1, "0.05", one), result(P3, "0.05", three), result(PS, "0.05", three)];
  const bench = benchmark(excess(P1, "x", "-0.02"), excess(P3, "x", "-0.03"), excess(PS, "x", "-0.03"));
  const signals = kind(evaluate(input(periods, bench, SOME_TRADES)), "BEHIND_BENCHMARK").signals;
  assertEquals(signals.length, 1);
  // three periods, two distinct windows
  assertEquals(signals[0].measures.length, 2);
});

Deno.test("ReviewSignalsTest.testOnlyOneWindowDoesNotFire", () => {
  const bought = item("x", plusMonths(VALUATION, -8));
  const periods = [result(P1, "0.05", bought), result(P3, "0.05", bought), result(PS, "0.05", bought)];
  const bench = benchmark(excess(P1, "x", "-0.02"), excess(P3, "x", "-0.02"), excess(PS, "x", "-0.02"));
  const r = evaluate(input(periods, bench, SOME_TRADES));
  assert(evaluated(kind(r, "BEHIND_BENCHMARK")));
  assertEquals(count(kind(r, "BEHIND_BENCHMARK")), 0);
});

// --- 2.4 behind-portfolio ---

Deno.test("ReviewSignalsTest.testHeldForTwoFullPeriodsBehindThePortfolio", () => {
  const one = item("x", ONE_YEAR).ret("0.03");
  const three = item("x", THREE_YEARS).ret("0.10");
  const five = item("x", FIVE_YEARS).ret("0.50");
  const periods = [result(P1, "0.08", one), result(P3, "0.21", three), result(PS, "0.40", five)];
  const r = evaluate(input(periods, null, SOME_TRADES));
  const signals = kind(r, "BEHIND_PORTFOLIO").signals;
  assertEquals(signals.length, 1);
  // return and portfolio return for two periods
  assertEquals(signals[0].measures.length, 4);
  assertEquals(signals[0].measures[1].metric, "PORTFOLIO_RETURN");
});

Deno.test("ReviewSignalsTest.testBoughtDuringThePeriodCountsOnlyTheFullPeriod", () => {
  const bought = minusYears(VALUATION, 2);
  const one = item("x", ONE_YEAR).ret("0.03");
  const three = item("x", bought).ret("0.10");
  const periods = [result(P1, "0.08", one), result(P3, "0.21", three)];
  const r = evaluate(input(periods, null, SOME_TRADES));
  assertEquals(count(kind(r, "BEHIND_PORTFOLIO")), 0);
});

Deno.test("ReviewSignalsTest.testFullPeriodToleranceIsSevenDays", () => {
  const late7 = item("x", plusDays(ONE_YEAR, 7)).ret("0.03");
  const late8 = item("y", plusDays(ONE_YEAR, 8)).ret("0.03");
  const late7Three = item("x", plusDays(THREE_YEARS, 7)).ret("0.03");
  const late8Three = item("y", plusDays(THREE_YEARS, 8)).ret("0.03");
  const periods = [result(P1, "0.08", late7, late8), result(P3, "0.21", late7Three, late8Three)];
  const signals = kind(evaluate(input(periods, null, SOME_TRADES)), "BEHIND_PORTFOLIO").signals;
  assertEquals(signals.length, 1);
  const subject = signals[0].subject;
  assert(subject.type === "instrument");
  assertEquals(subject.uuid, "x");
});

function taxedResult(p: Period, portfolioReturn: string, taxes: string, ...items: Item[]): PeriodResult {
  // an opening value of 10,000 and no deposits, so taxes of 100 add 1 percentage point back
  const zero = d("0");
  const performance: Performance = {
    openingDate: p.opening,
    closingDate: p.closing,
    reportingCurrency: "EUR",
    ttwror: d(portfolioReturn),
    irr: null,
    breakdown: {
      openingValue: d("10000"),
      unrealizedCapitalGains: zero,
      realizedCapitalGains: zero,
      income: zero,
      fees: zero,
      taxes: d(taxes),
      currencyGains: zero,
      netDeposits: zero,
      closingValue: d("10000"),
    },
  };
  return {
    period: p,
    performance,
    instruments: items.map((i) => i.build()),
    performanceChange: zero,
    cashAndOther: zero,
    kinds: [],
  };
}

Deno.test("ReviewSignalsTest.testBehindThePortfolioComparesBeforeTaxes", () => {
  // change instrument-return-basis, spec scenario "Same basis": PP's instrument return is before taxes, so the
  // portfolio's taxes are added back: +6.5% after taxes of 150 is +8.0% before taxes
  const one = item("x", ONE_YEAR).ret("0.07");
  const three = item("x", THREE_YEARS).ret("0.19");
  const periods = [taxedResult(P1, "0.065", "-150", one), taxedResult(P3, "0.18", "-150", three)];
  assertEquals(count(kind(evaluate(input(periods, null, SOME_TRADES)), "BEHIND_PORTFOLIO")), 1);
  const measures = kind(evaluate(input(periods, null, SOME_TRADES)), "BEHIND_PORTFOLIO").signals[0].measures;
  assertDec(measures[1].value, "0.08");
  // without taxes the instrument is ahead in both periods
  const untaxed = [taxedResult(P1, "0.065", "0", one), taxedResult(P3, "0.18", "0", three)];
  assertEquals(count(kind(evaluate(input(untaxed, null, SOME_TRADES)), "BEHIND_PORTFOLIO")), 0);
});

Deno.test("ReviewSignalsTest.testBehindThePortfolioUsesTheMonthlyReturnWithABenchmark", () => {
  // with a benchmark the portfolio's return before taxes comes from the comparison, linked from the intervals
  const one = item("x", ONE_YEAR).ret("0.07");
  const three = item("x", THREE_YEARS).ret("0.19");
  const periods = [taxedResult(P1, "0.065", "-150", one), taxedResult(P3, "0.18", "-150", three)];
  const bench = benchmark(
    {
      period: P1,
      portfolioReturn: null,
      benchmarkReturn: null,
      excess: null,
      instruments: [],
      beforeTax: null,
      portfolioBeforeTax: d("0.068"),
    },
    {
      period: P3,
      portfolioReturn: null,
      benchmarkReturn: null,
      excess: null,
      instruments: [],
      beforeTax: null,
      portfolioBeforeTax: d("0.19"),
    },
  );
  assertEquals(count(kind(evaluate(input(periods, bench, SOME_TRADES)), "BEHIND_PORTFOLIO")), 0);
});

// --- 2.5 return-for-risk ---

Deno.test("ReviewSignalsTest.testBenchmarkMaxDrawdownOfAKnownSeries", () => {
  // peak 120 falls to 90 (25 %), recovers to 130, falls to 117 (10 %)
  const series = prices({
    "2026-01-02": "100",
    "2026-01-05": "120",
    "2026-01-06": "90",
    "2026-01-07": "130",
    "2026-01-08": "117",
  });
  assertDec(series.maxDrawdown("2026-01-02", "2026-01-08"), "0.25");
  // from the peak on only the later fall counts
  assertDec(series.maxDrawdown("2026-01-07", "2026-01-08"), "0.1");
  assertEquals(series.maxDrawdown("2025-06-01", "2026-01-08"), null);
});

/** A series over the three-year window with a return of 25 % and a drawdown of 20 %. */
const threeYearSeries = () =>
  prices({
    [THREE_YEARS]: "100",
    [plusYears(THREE_YEARS, 1)]: "150",
    [plusDays(plusYears(THREE_YEARS, 1), 30)]: "120",
    [VALUATION]: "125",
  });

function riskInput(ret: string, drawdown: string): Input {
  const x = item("x", THREE_YEARS).ret(ret).dd(drawdown);
  const bench: BenchmarkInput = { prices: threeYearSeries(), periods: [] };
  return input([result(P3, "0.2", x)], bench, SOME_TRADES);
}

Deno.test("ReviewSignalsTest.testLowerReturnAndDeeperDrawdownFires", () => {
  const signals = kind(evaluate(riskInput("0.12", "0.35")), "RETURN_FOR_RISK").signals;
  assertEquals(signals.length, 1);
  const measures = signals[0].measures;
  assertEquals(measures.map((m) => m.metric), ["RETURN", "MAX_DRAWDOWN", "BENCHMARK_RETURN", "BENCHMARK_MAX_DRAWDOWN"]);
  assertDec(measures[2].value, "0.25");
  assertDec(measures[3].value, "0.2");
});

Deno.test("ReviewSignalsTest.testLowerReturnAndSmallerDrawdownDoesNotFire", () => {
  assertEquals(count(kind(evaluate(riskInput("0.12", "0.10")), "RETURN_FOR_RISK")), 0);
});

// --- 2.6 fund-duplication and held-via-funds ---

const RETRIEVED = "2026-02-01T12:00:00Z";
const SOURCE = providerAccount("synthetic", "test");

/** The state of one Java test instance: the maps and positions the helpers fill. */
class Portfolio {
  readonly owned = new Map<string, InstrumentResolution>();
  readonly resolutions = new Map<string, InstrumentResolution>();
  readonly compositions = new Map<string, FundComposition>();
  readonly positions: Position[] = [];

  async instrument(id: string, type: AssetType | null, company: string | null): Promise<CompositionInstrument> {
    const instrument: CompositionInstrument = { label: "Synthetic " + id, identifiers: { "synthetic:instrument": id } };
    const provenance = provenanceOf(SOURCE, "record-" + id, RETRIEVED);
    const evidence = instrumentEvidence(
      instrument.identifiers,
      { value: identifier("synthetic:instrument", id), provenance },
      type == null ? null : { value: type, provenance },
      company == null ? null : { value: identifier("synthetic:company", company), provenance },
    );
    this.resolutions.set(
      instrumentKey(instrument),
      await resolve(instrument, [evidence], () => {
        throw new Error("No network or enrichment during calculation");
      }, () => false),
    );
    return instrument;
  }

  holding(name: string, instrument: CompositionInstrument, amount: number): HeldInstrument {
    const security = heldInstrument(name);
    this.positions.push({ security, shares: new Dec(1), value: money("EUR", amount) });
    this.owned.set(security.uuid, this.resolutions.get(instrumentKey(instrument))!);
    return security;
  }

  composition(fund: CompositionInstrument, ...rows: [CompositionInstrument, string][]): void {
    const constituents: Constituent[] = rows.map(([instrument, weight]) => ({ instrument, weight }));
    this.compositions.set(identifierKey(this.resolutions.get(instrumentKey(fund))!.instrument!), {
      provenance: {
        source: SOURCE,
        fund,
        retrievedAt: RETRIEVED,
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator: "TOTAL_FUND_NAV",
      exposureBasis: "PHYSICAL_HOLDINGS",
      completeness: "UNKNOWN",
      constituents,
    });
  }

  valuation(): SecuritiesValuation {
    const total = this.positions.reduce((sum, p) => sum + p.value.amount, 0);
    return new SecuritiesValuation(VALUATION, this.positions, [], money("EUR", total));
  }

  lookThrough(): LookThroughResult {
    return calculateLookThrough(this.valuation(), this.owned, this.resolutions, this.compositions, new Map());
  }

  input(): Input {
    const look = this.lookThrough();
    return {
      periods: [],
      benchmark: null,
      trades: trades([]),
      securities: this.valuation(),
      lookThrough: look,
      overlap: FundOverlap.of(look),
    };
  }
}

Deno.test("ReviewSignalsTest.testTwoFundsOverlappingBySeventyPercent", async () => {
  const p = new Portfolio();
  const x = await p.instrument("x", "EQUITY", "company-x");
  const y = await p.instrument("y", "EQUITY", "company-y");
  const a = await p.instrument("fund-a", "FUND", null);
  const b = await p.instrument("fund-b", "FUND", null);
  const fundA = p.holding("Fund A", a, 20000);
  const fundB = p.holding("Fund B", b, 10000);
  p.composition(a, [x, "0.4"], [y, "0.4"]);
  p.composition(b, [x, "0.4"], [y, "0.3"]);

  const r = evaluate(p.input());
  const signals = kind(r, "FUND_DUPLICATION").signals;
  assertEquals(signals.length, 1);
  const subject = signals[0].subject;
  assert(subject.type === "fundPair");
  assertEquals(subject.firstUuid, fundA.uuid);
  assertEquals(subject.secondName, "Fund B");
  assertDec(signals[0].measures[0].value, "0.7");
  assertDec(signals[0].measures[1].value, "2");
  assertDec(signals[0].ordering, "200");
  assertEquals(signalsOfFund(r, fundA.uuid).length, 1);
  assertEquals(signalsOfFund(r, fundB.uuid).length, 1);
});

Deno.test("ReviewSignalsTest.testFundsBelowTheThresholdAndANonDecomposedFund", async () => {
  const p = new Portfolio();
  const x = await p.instrument("x", "EQUITY", "company-x");
  const y = await p.instrument("y", "EQUITY", "company-y");
  const a = await p.instrument("fund-a", "FUND", null);
  const b = await p.instrument("fund-b", "FUND", null);
  p.holding("Fund A", a, 20000);
  p.holding("Fund B", b, 10000);
  p.composition(a, [x, "0.4"], [y, "0.4"]);
  p.composition(b, [x, "0.1"], [y, "0.3"]);
  const r = evaluate(p.input());
  assert(evaluated(kind(r, "FUND_DUPLICATION")));
  assertEquals(count(kind(r, "FUND_DUPLICATION")), 0);

  // a fund without composition is not decomposed: a single decomposed fund is too few
  const single = new Portfolio();
  const x2 = await single.instrument("x", "EQUITY", "company-x");
  const a2 = await single.instrument("fund-a", "FUND", null);
  const b2 = await single.instrument("fund-b", "FUND", null);
  single.holding("Fund A", a2, 20000);
  single.holding("Fund B", b2, 10000);
  single.composition(a2, [x2, "0.4"]);
  const none = evaluate(single.input());
  assertEquals(kind(none, "FUND_DUPLICATION").reason, "FEWER_THAN_TWO_DECOMPOSED_FUNDS");
});

async function shareInFunds(fundWeight: string): Promise<Portfolio> {
  const p = new Portfolio();
  const x = await p.instrument("x", "EQUITY", "company-x");
  const y = await p.instrument("y", "EQUITY", "company-y");
  const a = await p.instrument("fund-a", "FUND", null);
  const b = await p.instrument("fund-b", "FUND", null);
  p.holding("Direct X", x, 4000);
  p.holding("Direct Y", y, 16000);
  p.holding("Fund A", a, 40000);
  p.holding("Fund B", b, 40000);
  p.composition(a, [x, fundWeight]);
  p.composition(b, [x, fundWeight]);
  return p;
}

Deno.test("ReviewSignalsTest.testShareAlsoHeldThroughTwoFunds", async () => {
  // 4 % direct and 2 * 0.8 % through the funds, of a total of 1000.00
  const r = evaluate((await shareInFunds("0.02")).input());
  const signals = kind(r, "HELD_VIA_FUNDS").signals;
  assertEquals(signals.length, 1);
  const measures = signals[0].measures;
  assertEquals(measures[0].metric, "DIRECT_SHARE");
  assertDec(measures[0].value, "0.04");
  assertDec(measures[1].value, "0.016");
  const funds = measures.filter((m) => m.metric === "FUND_CONTRIBUTION");
  assertEquals(funds.length, 2);
  assert(funds[0].label != null);
  const coverage = measures.find((m) => m.metric === "LOOK_THROUGH_COVERAGE")!;
  assert(coverage.value.gt(0));
  assertEquals(signals[0].subject.type, "company");
});

Deno.test("ReviewSignalsTest.testSmallExposureThroughFundsDoesNotFire", async () => {
  // 0.00375 of 40000 twice is 0.3 % of the total
  const r = evaluate((await shareInFunds("0.00375")).input());
  assert(evaluated(kind(r, "HELD_VIA_FUNDS")));
  assertEquals(count(kind(r, "HELD_VIA_FUNDS")), 0);
});

// --- 2.7 small-position, lot-at-loss, costs-vs-result ---

function securitiesInput(t: Trade[]): Input {
  const big = heldInstrument("Big");
  const small = heldInstrument("Leftover");
  const positions: Position[] = [
    { security: big, shares: new Dec(1), value: money("EUR", 99800) },
    { security: small, shares: new Dec(1), value: money("EUR", 200) },
  ];
  const valuation = new SecuritiesValuation(VALUATION, positions, [], money("EUR", 100000));
  return {
    periods: [],
    benchmark: null,
    trades: trades([...t]),
    securities: valuation,
    lookThrough: null,
    overlap: null,
  };
}

Deno.test("ReviewSignalsTest.testLeftoverPosition", () => {
  const r = evaluate(securitiesInput([]));
  const signals = kind(r, "SMALL_POSITION").signals;
  assertEquals(signals.length, 1);
  assertDec(signals[0].measures[0].value, "0.002");
  assertDec(signals[0].threshold, "0.005");
});

Deno.test("ReviewSignalsTest.testRecentPurchaseIsNotASmallPosition", () => {
  const base = securitiesInput([]);
  const small = base.securities!.positions[1].security;
  const recent = open(small.uuid, "2026-05-01", "2", "2");
  const r = evaluate({ ...base, trades: trades([recent]) });
  assertEquals(count(kind(r, "SMALL_POSITION")), 0);
  assertEquals(r.leftOut.get("RECENT_PURCHASE"), 1);
});

Deno.test("ReviewSignalsTest.testLotDownEighteenPercentWithoutBenchmark", () => {
  const lot = open("x", "2025-08-20", "2000", "1640");
  const ok = open("x", "2025-08-20", "2000", "1900");
  const r = evaluate(input([], null, trades([lot, ok])));
  const signals = kind(r, "LOT_AT_LOSS").signals;
  assertEquals(signals.length, 1);
  assertDec(signals[0].measures[0].value, "-0.18");
  assertEquals(signals[0].measures.length, 3);
  assertEquals(signalsOfLot(r, "x", "2025-08-20", d("10")).length, 1);
});

Deno.test("ReviewSignalsTest.testLotAtLossShowsTheBenchmarkReturnWhenAvailable", () => {
  const lot = open("x", "2025-08-20", "2000", "1640");
  const series = prices({ "2025-08-19": "100", [VALUATION]: "110" });
  const bench: BenchmarkInput = { prices: series, periods: [] };
  const signals = kind(evaluate(input([], bench, trades([lot]))), "LOT_AT_LOSS").signals;
  assertEquals(signals[0].measures[3].metric, "BENCHMARK_RETURN");
  assertDec(signals[0].measures[3].value, "0.1");
});

Deno.test("ReviewSignalsTest.testCostsTakeAThirdOfTheGain", () => {
  // gross 300, fees and taxes 100, contribution 200
  const x = item("x", ONE_YEAR).costs("60", "40", "200");
  const r = evaluate(input([result(P1, "0.05", x)], null, SOME_TRADES));
  const signals = kind(r, "COSTS_VS_RESULT").signals;
  assertEquals(signals.length, 1);
  assertDec(signals[0].measures[0].value, "300");
  assertDec(signals[0].measures[1].value, "100");
  assertDec(signals[0].measures[2].value, new Dec(new DECIMAL64(1).div(3)).toString());
});

Deno.test("ReviewSignalsTest.testNegativeGrossResultDoesNotFire", () => {
  // gross -200 with fees 20: contribution -220
  const x = item("x", ONE_YEAR).costs("20", "0", "-220");
  const r = evaluate(input([result(P1, "0.05", x)], null, SOME_TRADES));
  assert(evaluated(kind(r, "COSTS_VS_RESULT")));
  assertEquals(count(kind(r, "COSTS_VS_RESULT")), 0);
});

Deno.test("ReviewSignalsTest.testSignalsOfAKindAreOrderedByValue", () => {
  const a = item("a", ONE_YEAR).costs("60", "40", "200").withClosing("500");
  const b = item("b", ONE_YEAR).costs("60", "40", "200").withClosing("900");
  const r = evaluate(input([result(P1, "0.05", a, b)], null, SOME_TRADES));
  const signals = kind(r, "COSTS_VS_RESULT").signals;
  assertEquals(subjectKey(signals[0].subject), "b");
  assertEquals(subjectKey(signals[1].subject), "a");
  assert(anchor(signals[0]).startsWith("costs-vs-result-"));
});

// --- 2.8 not evaluated ---

Deno.test("ReviewSignalsTest.testRunWithoutBenchmark", () => {
  const one = item("x", ONE_YEAR).ret("0.03");
  const r = evaluate(input([result(P1, "0.08", one)], null, SOME_TRADES));
  assertEquals(kind(r, "BEHIND_BENCHMARK").reason, "NO_BENCHMARK");
  assertEquals(kind(r, "RETURN_FOR_RISK").reason, "NO_BENCHMARK");
  assert(evaluated(kind(r, "BEHIND_PORTFOLIO")));
  assert(evaluated(kind(r, "COSTS_VS_RESULT")));
  assert(evaluated(kind(r, "LOT_AT_LOSS")));
});

Deno.test("ReviewSignalsTest.testFileWithoutTrades", () => {
  const r = evaluate(input([], benchmark(), trades([])));
  for (
    const k of ["BEHIND_BENCHMARK", "BEHIND_PORTFOLIO", "RETURN_FOR_RISK", "LOT_AT_LOSS", "COSTS_VS_RESULT"] as const
  ) {
    assertEquals(kind(r, k).reason, "NO_TRADES");
  }
  assertEquals(kind(r, "HELD_VIA_FUNDS").reason, "NO_LOOK_THROUGH");
  assertEquals(kind(r, "FUND_DUPLICATION").reason, "FEWER_THAN_TWO_DECOMPOSED_FUNDS");
  assertEquals(kind(r, "SMALL_POSITION").reason, "NO_SECURITIES_VALUE");
  assert(signalsOf(r).length === 0);
});

// --- extra tests for lines the Java suite does not reach ---

Deno.test("subject keys and anchors are stable and safe for the page", async () => {
  const p = new Portfolio();
  const x = await p.instrument("x", "EQUITY", "company-x");
  const y = await p.instrument("y", "EQUITY", "company-y");
  const a = await p.instrument("fund-a", "FUND", null);
  const b = await p.instrument("fund-b", "FUND", null);
  const fundA = p.holding("Fund A", a, 20000);
  const fundB = p.holding("Fund B", b, 10000);
  p.holding("Direct X", x, 4000);
  p.composition(a, [x, "0.4"], [y, "0.4"]);
  p.composition(b, [x, "0.4"], [y, "0.3"]);
  const r = evaluate(p.input());
  assertEquals(subjectKey(kind(r, "FUND_DUPLICATION").signals[0].subject), fundA.uuid + "+" + fundB.uuid);
  assertEquals(anchor(kind(r, "FUND_DUPLICATION").signals[0]), "fund-duplication-" + fundA.uuid + "-" + fundB.uuid);
  const company = kind(r, "HELD_VIA_FUNDS").signals[0];
  assertEquals(subjectKey(company.subject), "synthetic:company:company-x");
  assertEquals(anchor(company), "held-via-funds-synthetic-company-company-x");

  const lot =
    kind(evaluate(input([], null, trades([open("x", "2025-08-20", "2000", "1000")]))), "LOT_AT_LOSS").signals[0];
  assertEquals(subjectKey(lot.subject), "x@2025-08-20@10");
  assertEquals(anchor(lot), "lot-at-loss-x-2025-08-20-10");
});

Deno.test("unavailable periods, closed lots, lots without values and instruments without expenses are skipped", () => {
  const unavailable: PeriodResult = { ...result(P1, "0.05", item("x", ONE_YEAR)), period: { ...P1, available: false } };
  const noPeriod = evaluate(input([unavailable], null, SOME_TRADES));
  assertEquals(kind(noPeriod, "BEHIND_PORTFOLIO").reason, "NO_PERIOD");
  assertEquals(kind(noPeriod, "COSTS_VS_RESULT").reason, "NO_PERIOD");

  const closed: Trade = { ...open("x", "2025-08-20", "2000", "1000"), end: "2026-01-02T00:00" };
  const unknownDirection: Trade = { ...open("x", "2025-08-20", "2000", "1000"), direction: "sideways" };
  const noEntry: Trade = { ...open("x", "2025-08-20", "2000", "1000"), entryValue: null };
  const noExit: Trade = { ...open("x", "2025-08-20", "2000", "1000"), exitValue: null };
  const zeroEntry = open("x", "2025-08-20", "0", "1000");
  const lots = trades([closed, unknownDirection, noEntry, noExit, zeroEntry]);
  const lotResult = evaluate(input([], null, lots));
  assert(evaluated(kind(lotResult, "LOT_AT_LOSS")));
  assertEquals(count(kind(lotResult, "LOT_AT_LOSS")), 0);

  const built = item("x", ONE_YEAR).costs("60", "40", "200").build();
  const withoutExpenses: InstrumentResult = { ...built, performance: { ...built.performance, expenses: null } };
  const period: PeriodResult = { ...result(P1, "0.05"), instruments: [withoutExpenses] };
  assertEquals(count(kind(evaluate(input([period], null, SOME_TRADES)), "COSTS_VS_RESULT")), 0);
});

Deno.test("costs below a quarter of the gross result do not fire and the instrument stays in the count", () => {
  // gross 1000, costs 100
  const x = item("x", ONE_YEAR).costs("60", "40", "900");
  const r = evaluate(input([result(P1, "0.05", x)], null, SOME_TRADES));
  assert(evaluated(kind(r, "COSTS_VS_RESULT")));
  assertEquals(count(kind(r, "COSTS_VS_RESULT")), 0);
  assertEquals(signalsOfInstrument(r, "x").length, 0);
});
