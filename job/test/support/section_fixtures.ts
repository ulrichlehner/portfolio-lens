// Mirror of src/test/java/io/portfoliolens/page/SectionFixtures.java: the synthetic inputs of the four sections of the
// classic page that the vectors of java_page_vectors.json were produced on. The data is literal and the same in both
// languages; every case renders the four sections.
import type {
  BeforeTax,
  InstrumentBenchmark,
  OpenLotBenchmark,
  PeriodBenchmark,
} from "../../src/core/benchmark_comparison.ts";
import type { CompanyAttributes } from "../../src/core/company_attributes.ts";
import { emptySnapshot, type Snapshot } from "../../src/core/company_enrichment_service.ts";
import { Dec } from "../../src/core/decimal.ts";
import { type Identifier, identifier } from "../../src/core/instrument_evidence.ts";
import { identifierKey } from "../../src/core/look_through_result.ts";
import type { InstrumentKind } from "../../src/core/instrument_kind.ts";
import type { Risk } from "../../src/core/monthly_returns.ts";
import type { InstrumentResult, KindTotal, PeriodResult } from "../../src/core/performance_analysis.ts";
import type { Period, PeriodKind } from "../../src/core/performance_periods.ts";
import { type Budget, riskBudget } from "../../src/core/risk_budget.ts";
import type { Result as SignalsResult } from "../../src/core/review_signals.ts";
import type { StrategyResult } from "../../src/core/strategy_check.ts";
import { OverviewSection } from "../../src/page/overview_section.ts";
import type { PerformanceInput } from "../../src/page/performance_input.ts";
import { without } from "../../src/page/performance_input.ts";
import { PerformanceSection } from "../../src/page/performance_section.ts";
import { ReviewSection } from "../../src/page/review_section.ts";
import { StrategySection } from "../../src/page/strategy_section.ts";
import { type CompanyRow, LookThroughViewPresenter, type Model } from "../../src/page/look_through_view_presenter.ts";
import { PageFixture } from "./page_fixture.ts";

export const OPENING = "2020-01-01";
export const CLOSING = "2026-01-15";
export const QUALITY_LINE = '<a class="chip quality-line" href="#quality" data-view="quality"><span>Quality</span></a>';

const d = (text: string) => new Dec(text);
const periodOf = (kind: PeriodKind, available = true): Period => ({
  kind,
  opening: OPENING,
  closing: CLOSING,
  available,
});
const periodOn = (kind: PeriodKind, opening: string, available: boolean): Period => ({
  kind,
  opening,
  closing: CLOSING,
  available,
});

function resultOf(
  period: Period,
  instruments: readonly InstrumentResult[] = [],
  kinds: readonly KindTotal[] = [],
  change = "0",
  cash = "0",
): PeriodResult {
  const zero = d("0");
  return {
    period,
    performance: {
      openingDate: period.opening,
      closingDate: period.closing,
      reportingCurrency: "EUR",
      ttwror: d("0.08"),
      irr: d("0.07"),
      breakdown: {
        openingValue: d("50000"),
        unrealizedCapitalGains: zero,
        realizedCapitalGains: zero,
        income: zero,
        fees: zero,
        taxes: zero,
        currencyGains: zero,
        netDeposits: zero,
        closingValue: d("50000"),
      },
    },
    instruments,
    performanceChange: d(change),
    cashAndOther: d(cash),
    kinds,
  };
}

function beforeTax(capital = "50000"): BeforeTax {
  return {
    beforeTax: d("4000"),
    earned: d("4500"),
    capital: d(capital),
    comparedWeight: d("1"),
    totalWeight: d("1"),
    taxesPaid: d("100"),
    unrealized: d("300"),
    items: [{ taxes: d("100"), base: d("200"), unrealized: d("100") }],
    leftOut: new Map(),
  };
}

function comparison(
  period: Period,
  before: BeforeTax = beforeTax(),
  instruments: readonly InstrumentBenchmark[] = [],
): PeriodBenchmark {
  return {
    period,
    portfolioReturn: d("0.08"),
    benchmarkReturn: d("0.09"),
    excess: d("-0.01"),
    instruments,
    beforeTax: before,
    portfolioBeforeTax: d("0.08"),
  };
}

function instrument(
  uuid: string,
  name: string,
  kind: InstrumentKind,
  contribution: string,
  start: string,
  end: string,
  shortHolding: boolean,
  incomplete: boolean,
  detailed: boolean,
  soldOut: boolean,
): InstrumentResult {
  return {
    performance: {
      uuid,
      name,
      currencyCode: "EUR",
      valuation: {
        shares: soldOut ? d("0") : d("11"),
        openingValue: d("1000.50"),
        closingValue: soldOut ? d("0") : d("1200"),
        periodCostBasis: d("900"),
      },
      gains: {
        realizedCapitalGains: d("10"),
        realizedCurrencyComponent: d("0"),
        unrealizedCapitalGains: d("300"),
        unrealizedCurrencyComponent: d("-1.5"),
      },
      income: { dividends: d("12.25"), dividendCount: 2, lastDividend: "2025-12-01" },
      expenses: { fees: d("1.5"), taxes: d("2.5") },
      moneyWeighted: { irr: d("0.0712") },
      timeWeighted: { ttwror: d("0.08"), ttwrorAnnualized: null },
      risk: { volatility: d("0.12"), semiVolatility: null, maxDrawdown: d("-0.2"), longestDrawdownDays: 40 },
    },
    kind,
    contribution: d(contribution),
    currencyPart: d("-1.5"),
    annualizedReturn: d("0.0000001"),
    holdingWindow: { start, end },
    shortHolding,
    incomplete,
    lots: detailed
      ? [{
        instrumentUuid: uuid,
        start,
        end,
        startedInPeriod: true,
        open: true,
        shares: d("11"),
        capital: d("840"),
        exclusion: null,
      }, {
        instrumentUuid: uuid,
        start: "2025-06-06",
        end,
        startedInPeriod: false,
        open: false,
        shares: d("1.5"),
        capital: null,
        exclusion: "NO_ENTRY_VALUE",
      }]
      : [],
    trades: detailed
      ? [{
        status: "open",
        direction: "long",
        instrumentUuid: uuid,
        instrumentName: name,
        start: `${start}T00:00`,
        end: null,
        shares: d("11"),
        entryValue: d("840"),
        exitValue: d("831.6"),
        profitLoss: d("-8.4"),
        returnRate: d("-0.01"),
        holdingPeriodDays: 1232,
      }, {
        status: "closed",
        direction: "short",
        instrumentUuid: uuid,
        instrumentName: name,
        start: "2024-01-02T09:30:15",
        end: "2024-02-03T10:00:00.5",
        shares: d("2"),
        entryValue: null,
        exitValue: null,
        profitLoss: null,
        returnRate: null,
        holdingPeriodDays: 32,
      }]
      : [],
  };
}

const richInstrument = () =>
  instrument(
    "00000000-0000-4000-8000-000000000001",
    "Synthetic fund",
    "FUND",
    "300.7",
    "2023-03-06",
    CLOSING,
    false,
    false,
    true,
    false,
  );

function okInput(): PerformanceInput {
  const since = periodOf("SINCE_FIRST_TRADE");
  const year = periodOf("ONE_YEAR");
  return {
    ...without("OK", null, "EUR", "OK", CLOSING, "IE00SYNTH0001", null),
    periods: [since, year],
    results: [resultOf(since), resultOf(year)],
    benchmarks: [comparison(since)],
  };
}

function rich(taxRate: boolean, trackingError: boolean): PerformanceInput {
  const since = periodOf("SINCE_FIRST_TRADE");
  const year = periodOf("ONE_YEAR");
  const first = resultOf(since, [richInstrument()], [{
    kind: "FUND",
    contribution: d("300.7"),
    currencyPart: d("-1.5"),
    instruments: 1,
  }]);
  const noCapital = comparison(periodOf("THREE_YEARS"), beforeTax("0"));
  const lot: OpenLotBenchmark = {
    instrumentUuid: "00000000-0000-4000-8000-000000000001",
    instrumentName: "Synthetic fund",
    start: "2025-06-06",
    shares: d("1.5"),
    entryValue: d("100"),
    currentValue: d("90"),
    lotReturn: d("-0.1"),
    benchmarkReturn: d("0.02"),
    excessReturn: null,
    moneyDifference: d("-12"),
    shortHolding: true,
  };
  return {
    ...okInput(),
    results: [first, resultOf(year)],
    benchmarks: [comparison(since), noCapital],
    openLots: [lot],
    benchmarkName: "Synthetic benchmark",
    taxRate: taxRate ? { rate: d("0.25"), set: true, name: "Synthetic rate" } : null,
    gold: {
      id: "XX0000000GLD",
      name: "Synthetic gold",
      state: "OK",
      lastPriceDate: "2026-01-14",
      comparisons: [comparison(since)],
    },
    growth: [{
      kind: "SINCE_FIRST_TRADE",
      points: [
        { date: "2025-12-31", portfolio: 100, benchmark: 100, gold: null },
        { date: "2026-01-15", portfolio: 108.123456789, benchmark: 1.0e-5, gold: 1.0e7 },
      ],
    }],
    valuationDate: "2026-01-15",
    comparisonStart: "2021-01-01",
    trackingError: trackingError ? 0.0123 : null,
    stretches: [{
      kind: "SINCE_FIRST_TRADE",
      stretches: [
        { kind: "YEAR", opening: "2025-01-01", closing: "2025-12-31", difference: d("-120.5"), partial: false },
        { kind: "QUARTER", opening: "2025-12-31", closing: "2026-01-15", difference: d("10"), partial: true },
      ],
    }],
  };
}

function multi(): PerformanceInput {
  const ytd = periodOn("YEAR_TO_DATE", "2025-12-31", true);
  const one = periodOn("ONE_YEAR", "2025-01-15", false);
  const three = periodOn("THREE_YEARS", "2023-01-15", true);
  const since = periodOf("SINCE_FIRST_TRADE");
  const a = instrument("a-fund", "Synthetic fund A", "FUND", "120.5", "2020-02-01", CLOSING, false, false, true, false);
  const b = instrument(
    "b-share",
    "Synthetic share B",
    "SHARE",
    "-30",
    "2025-12-20",
    CLOSING,
    true,
    false,
    false,
    false,
  );
  const c = instrument(
    "c-sold",
    "Synthetic sold C",
    "SHARE",
    "55.25",
    "2021-01-01",
    "2024-05-06",
    false,
    false,
    false,
    true,
  );
  const o = instrument("d-other", "Synthetic other D", "OTHER", "5", "2022-02-02", CLOSING, false, true, false, false);
  const totals: KindTotal[] = [
    { kind: "FUND", contribution: d("120.5"), currencyPart: d("-1.5"), instruments: 1 },
    { kind: "SHARE", contribution: d("25.25"), currencyPart: d("0"), instruments: 2 },
    { kind: "OTHER", contribution: d("5"), currencyPart: d("0"), instruments: 1 },
  ];
  const withEmpty: KindTotal[] = [
    totals[0],
    totals[1],
    { kind: "OTHER", contribution: d("0"), currencyPart: d("0"), instruments: 0 },
  ];
  const results = [
    resultOf(ytd, [a, b], withEmpty, "812.345", "-4.5"),
    resultOf(three, [a, c], totals.slice(0, 2), "-20.005", "1"),
    resultOf(since, [a, b, c, o], totals, "95.5", "0"),
  ];
  const ib: InstrumentBenchmark[] = [
    {
      uuid: "a-fund",
      benchmarkReturn: d("0.05"),
      excessReturn: d("-0.01"),
      moneyExcess: d("-30"),
      partial: false,
      beforeTax: d("100"),
      earned: d("130"),
      capital: d("3000"),
      taxes: d("5"),
      unrealized: d("20"),
      taxBase: d("15"),
    },
    {
      uuid: "b-share",
      benchmarkReturn: null,
      excessReturn: null,
      moneyExcess: null,
      partial: true,
      beforeTax: d("-30"),
      earned: d("-30"),
      capital: d("500"),
      taxes: d("0"),
      unrealized: d("0"),
      taxBase: d("0"),
    },
    {
      uuid: "c-sold",
      benchmarkReturn: d("0.2"),
      excessReturn: d("0.01"),
      moneyExcess: d("12.5"),
      partial: false,
      beforeTax: d("55.25"),
      earned: d("43"),
      capital: d("700"),
      taxes: d("1"),
      unrealized: d("0"),
      taxBase: d("2"),
    },
  ];
  const left: BeforeTax = {
    beforeTax: d("-250"),
    earned: d("-100"),
    capital: d("40000"),
    comparedWeight: d("45000"),
    totalWeight: d("50000"),
    taxesPaid: d("100"),
    unrealized: d("300"),
    items: [{ taxes: d("100"), base: d("200"), unrealized: d("100") }],
    leftOut: new Map([["NO_PRICE", 1]]),
  };
  return {
    ...without("OK", null, "USD", "OK", CLOSING, "IE00SYNTH0001", null),
    periods: [ytd, one, three, since],
    results,
    benchmarks: [
      comparison(ytd, beforeTax(), ib),
      comparison(three, beforeTax(), ib.slice(0, 1)),
      comparison(since, left, ib),
    ],
    openLots: [{
      instrumentUuid: "a-fund",
      instrumentName: "Synthetic fund A",
      start: "2025-06-06",
      shares: d("1.5"),
      entryValue: d("100"),
      currentValue: d("90"),
      lotReturn: d("-0.1"),
      benchmarkReturn: null,
      excessReturn: null,
      moneyDifference: null,
      shortHolding: false,
    }, {
      instrumentUuid: "c-sold",
      instrumentName: "Synthetic sold C",
      start: "2021-03-01",
      shares: d("2.5"),
      entryValue: d("1000"),
      currentValue: d("700"),
      lotReturn: d("-0.3"),
      benchmarkReturn: d("0.1"),
      excessReturn: d("-0.4"),
      moneyDifference: d("-4"),
      shortHolding: true,
    }],
    tradeWarnings: 2,
    taxRate: { rate: d("0.26375"), set: false, name: null },
    gold: {
      id: "XX0000000GLD",
      name: null,
      state: "STALE",
      lastPriceDate: "2026-01-10",
      comparisons: [comparison(since)],
    },
    growth: [{
      kind: "YEAR_TO_DATE",
      points: [
        { date: "2025-12-31", portfolio: 100, benchmark: 100, gold: null },
        { date: "2026-01-15", portfolio: 101.5, benchmark: 100.5, gold: null },
      ],
    }, {
      kind: "SINCE_FIRST_TRADE",
      points: [
        { date: "2020-01-01", portfolio: 100, benchmark: 100, gold: 100 },
        { date: "2023-01-01", portfolio: 90.25, benchmark: 95.5, gold: 110.5 },
        { date: "2026-01-15", portfolio: 140.75, benchmark: 150.5, gold: 130 },
      ],
    }],
    comparisonStart: "2020-06-30",
    trackingError: 0.045,
    stretches: [{
      kind: "THREE_YEARS",
      stretches: [
        { kind: "YEAR", opening: "2023-01-15", closing: "2024-01-15", difference: d("5"), partial: false },
        { kind: "YEAR", opening: "2024-01-15", closing: "2025-01-15", difference: d("-7.5"), partial: true },
      ],
    }],
  };
}

function noBenchmark(state: PerformanceInput["benchmarkState"]): PerformanceInput {
  const ok = okInput();
  return { ...without("OK", null, "EUR", state, null, null, null), periods: ok.periods, results: ok.results };
}

export function performance(variant: string): PerformanceInput {
  switch (variant) {
    case "rich":
      return rich(true, true);
    case "noTax":
      return rich(false, false);
    case "multi":
      return multi();
    case "noBenchmark":
      return noBenchmark("NOT_CONFIGURED");
    case "noPeriods":
      return {
        ...without("OK", null, "EUR", "OK", CLOSING, "IE00SYNTH0001", null),
        periods: [periodOf("ONE_YEAR", false)],
      };
    case "okNoComparison": {
      const ok = okInput();
      return { ...ok, benchmarks: [] };
    }
    case "noKey":
      return noBenchmark("NO_KEY");
    case "unconfirmed":
      return noBenchmark("NOT_CONFIRMED");
    case "unknownCurrency":
      return noBenchmark("UNKNOWN_CURRENCY");
    case "unavailable":
      return noBenchmark("UNAVAILABLE");
    case "stale":
      return { ...rich(true, true), benchmarkState: "STALE", benchmarkLastPriceDate: "2026-01-10", tradeWarnings: 1 };
    case "noTrades":
      return without("NO_TRADES", null, "EUR", "OK", CLOSING, "IE00SYNTH0001", null);
    case "failed":
      return without("FAILED", "PP did not answer", "EUR", "NOT_CONFIRMED", CLOSING, "IE00SYNTH0001", null);
    default:
      throw new Error(variant);
  }
}

export const company = (id: string): Identifier => identifier("synthetic:company", id);

type Signal = SignalsResult["kinds"][number]["signals"][number];

function signal(kind: Signal["kind"], subject: Signal["subject"]): Signal {
  return {
    kind,
    subject,
    measures: [
      {
        metric: "EXCESS_RETURN",
        value: d("-0.05"),
        period: "ONE_YEAR",
        window: { start: "2025-01-15", end: "2026-01-15" },
        label: null,
      },
      { metric: "OVERLAP", value: d("0.7"), period: null, window: null, label: "x" },
    ],
    threshold: d("0.03"),
    ordering: d("-0.05"),
  };
}

export function signals(variant: string): SignalsResult {
  if (variant === "none") {
    return {
      kinds: [
        { kind: "BEHIND_BENCHMARK", reason: "NO_TRADES", signals: [] },
        { kind: "FUND_DUPLICATION", reason: "NO_LOOK_THROUGH", signals: [] },
      ],
      leftOut: new Map(),
    };
  }
  if (variant === "reasons") {
    return {
      kinds: SIGNAL_KINDS.map((kind, i) => ({ kind, reason: REASONS[i % REASONS.length], signals: [] })),
      leftOut: new Map(),
    };
  }
  if (variant === "wide") return wide();
  return {
    kinds: [
      {
        kind: "BEHIND_BENCHMARK",
        reason: null,
        signals: [signal("BEHIND_BENCHMARK", { type: "instrument", uuid: "u1", name: "Synthetic fund" })],
      },
      {
        kind: "FUND_DUPLICATION",
        reason: null,
        signals: [signal("FUND_DUPLICATION", {
          type: "fundPair",
          firstUuid: "u1",
          firstName: "A",
          secondUuid: "u2",
          secondName: "B",
        })],
      },
      {
        kind: "HELD_VIA_FUNDS",
        reason: null,
        signals: [signal("HELD_VIA_FUNDS", { type: "company", identity: company("CO-A"), label: "Company A" })],
      },
      {
        kind: "LOT_AT_LOSS",
        reason: null,
        signals: [signal("LOT_AT_LOSS", {
          type: "lot",
          instrumentUuid: "u1",
          instrumentName: "Synthetic fund",
          start: "2025-06-06",
          shares: d("1.5"),
        })],
      },
      { kind: "RETURN_FOR_RISK", reason: "NO_BENCHMARK", signals: [] },
    ],
    leftOut: new Map([["RECENT_LOT", 1], ["SHORT_HOLDING", 2]]),
  };
}

/** The kinds in the order of the Java enum SignalKind, the reasons in that of NotEvaluated, the left-out reasons in LeftOut. */
const SIGNAL_KINDS: readonly SignalsResult["kinds"][number]["kind"][] = [
  "BEHIND_BENCHMARK",
  "BEHIND_PORTFOLIO",
  "RETURN_FOR_RISK",
  "FUND_DUPLICATION",
  "HELD_VIA_FUNDS",
  "SMALL_POSITION",
  "LOT_AT_LOSS",
  "COSTS_VS_RESULT",
];
const REASONS = [
  "NO_BENCHMARK",
  "FEWER_THAN_TWO_DECOMPOSED_FUNDS",
  "NO_LOOK_THROUGH",
  "NO_TRADES",
  "NO_PERIOD",
  "NO_SECURITIES_VALUE",
] as const;
const LEFT_OUT = ["SHORT_HOLDING", "RECENT_LOT", "RECENT_PURCHASE", "INCOMPLETE_LOT_DATA", "SHORT_POSITION"] as const;

type Measure = Signal["measures"][number];

const m = (metric: Measure["metric"], value: string, period: PeriodKind | null): Measure => ({
  metric,
  value: d(value),
  period,
  window: null,
  label: null,
});

function wideSignal(
  kind: Signal["kind"],
  subject: Signal["subject"],
  ordering: string,
  ...measures: Measure[]
): Signal {
  return { kind, subject, measures, threshold: d("0.03"), ordering: d(ordering) };
}

function wide(): SignalsResult {
  const fund = { type: "instrument", uuid: "a-fund", name: "Synthetic fund A" } as const;
  const sold = { type: "instrument", uuid: "c-sold", name: "Synthetic sold C" } as const;
  const share = { type: "instrument", uuid: "b-share", name: "Synthetic share B" } as const;
  const kinds: SignalsResult["kinds"][number][] = [
    {
      kind: "BEHIND_BENCHMARK",
      reason: null,
      signals: [
        wideSignal(
          "BEHIND_BENCHMARK",
          sold,
          "-0.08",
          m("EXCESS_RETURN", "-0.08", "ONE_YEAR"),
          m("EXCESS_RETURN", "-0.02", "THREE_YEARS"),
          m("EXCESS_RETURN", "0.01", "SINCE_FIRST_TRADE"),
        ),
        wideSignal("BEHIND_BENCHMARK", fund, "-0.03", m("EXCESS_RETURN", "-0.03", null)),
        wideSignal("BEHIND_BENCHMARK", share, "0"),
      ],
    },
    {
      kind: "BEHIND_PORTFOLIO",
      reason: null,
      signals: [wideSignal(
        "BEHIND_PORTFOLIO",
        fund,
        "-0.1",
        m("RETURN", "-0.04", "ONE_YEAR"),
        m("PORTFOLIO_RETURN", "0.06", "ONE_YEAR"),
        m("RETURN", "0.02", "THREE_YEARS"),
        m("PORTFOLIO_RETURN", "0.09", "THREE_YEARS"),
      )],
    },
    {
      kind: "RETURN_FOR_RISK",
      reason: null,
      signals: [
        wideSignal(
          "RETURN_FOR_RISK",
          sold,
          "-0.2",
          m("RETURN", "0.05", "SINCE_FIRST_TRADE"),
          m("BENCHMARK_RETURN", "0.07", "SINCE_FIRST_TRADE"),
          m("MAX_DRAWDOWN", "-0.35", "SINCE_FIRST_TRADE"),
          m("BENCHMARK_MAX_DRAWDOWN", "-0.2", "SINCE_FIRST_TRADE"),
        ),
        wideSignal(
          "RETURN_FOR_RISK",
          fund,
          "-0.1",
          m("RETURN", "-0.01", "SINCE_FIRST_TRADE"),
          m("MAX_DRAWDOWN", "-0.1", "SINCE_FIRST_TRADE"),
        ),
      ],
    },
    {
      kind: "FUND_DUPLICATION",
      reason: null,
      signals: [wideSignal(
        "FUND_DUPLICATION",
        { type: "fundPair", firstUuid: "a-fund", firstName: "Fund A", secondUuid: "c-sold", secondName: "Sold C" },
        "-0.8",
        m("OVERLAP", "0.8", null),
        m("SHARED_COMPANIES", "42", null),
      )],
    },
    {
      kind: "HELD_VIA_FUNDS",
      reason: null,
      signals: [wideSignal(
        "HELD_VIA_FUNDS",
        { type: "company", identity: company("CO-B"), label: "Company B" },
        "-0.09",
        m("FUND_SHARE", "0.06", null),
        m("DIRECT_SHARE", "0.03", null),
        m("FUND_CONTRIBUTION", "0.02", null),
        m("LOOK_THROUGH_COVERAGE", "0.9", null),
      )],
    },
    {
      kind: "SMALL_POSITION",
      reason: null,
      signals: [wideSignal("SMALL_POSITION", share, "-0.002", m("VALUE_SHARE", "0.002", null))],
    },
    {
      kind: "LOT_AT_LOSS",
      reason: null,
      signals: [
        wideSignal(
          "LOT_AT_LOSS",
          {
            type: "lot",
            instrumentUuid: "c-sold",
            instrumentName: "Synthetic sold C",
            start: "2021-03-01",
            shares: d("2.50"),
          },
          "-0.3",
          m("LOT_RETURN", "-0.3", null),
          m("BENCHMARK_RETURN", "0.1", null),
          m("ENTRY_VALUE", "1000", null),
          m("CURRENT_VALUE", "700", null),
        ),
        wideSignal(
          "LOT_AT_LOSS",
          {
            type: "lot",
            instrumentUuid: "a-fund",
            instrumentName: "Synthetic fund A",
            start: "2025-06-06",
            shares: d("1.5"),
          },
          "-0.12",
          m("LOT_RETURN", "-0.12", null),
        ),
      ],
    },
    {
      kind: "COSTS_VS_RESULT",
      reason: null,
      signals: [wideSignal(
        "COSTS_VS_RESULT",
        fund,
        "0.4",
        m("GROSS_RESULT", "500", null),
        m("COSTS", "-200", null),
        m("COSTS_SHARE", "0.4", null),
      )],
    },
  ];
  return { kinds, leftOut: new Map(LEFT_OUT.map((reason, i) => [reason, i + 1])) };
}

const lot = () => ({
  uuid: "u1",
  name: "Synthetic fund",
  start: "2025-06-06",
  shares: d("1.5"),
  entry: d("100"),
  current: d("90"),
});

function row(key: string) {
  const total = key === "total";
  return {
    key,
    label: total ? "" : "Synthetic",
    core: key === "core",
    members: [{ name: "Synthetic fund", overlap: d("0.5") }, { name: "Other", overlap: null }],
    share: d("0.4"),
    firstHeld: "2023-03-06",
    moneyExcess: d("-20"),
    perYear: total ? null : d("-5"),
    sold: false,
    verdict: total ? null : { kind: "LUCK" as const, months: 40, yearsNeeded: 12.5 },
  };
}

export function strategy(variant: string): StrategyResult | null {
  if (variant === "none") return null;
  const risk: Risk = {
    months: 40,
    meanExcess: -0.001,
    trackingError: 0.02,
    informationRatio: -0.5,
    beta: 0.95,
    alpha: 0,
    exposure: 1,
    yearsNeeded: null,
    residualRisk: 0.01,
    alphaYearsNeeded: 8,
  };
  if (variant === "minimal") {
    return {
      cost: {
        fees: d("3"),
        taxes: d("0"),
        running: d("0"),
        total: d("3"),
        share: d("0.0005"),
        unknownTer: [],
        years: 0.5,
        funds: null,
        ters: [],
      },
      evidence: { years: [], months: 5, risk: null },
      chain: null,
      taxStep: null,
      range: null,
      switches: [],
      sales: [],
      drags: [],
      bets: null,
    };
  }
  return {
    cost: {
      fees: d("12"),
      taxes: d("30"),
      running: d("20"),
      total: d("62"),
      share: d("0.01"),
      unknownTer: ["Synthetic unknown"],
      years: 2.75,
      funds: { portfolio: d("0.002"), benchmark: d("0.0007"), unknown: [] },
      ters: [{ uuid: "u1", name: "Synthetic fund", ter: d("0.002") }],
    },
    evidence: { years: [{ year: 2025, portfolio: d("0.08"), benchmark: d("0.09") }], months: 40, risk },
    chain: { beforeCosts: 0.1, fees: 0.001, running: 0.002, beforeTax: 0.097, taxes: 0.02, afterTax: 0.077 },
    taxStep: { before: d("-500"), paid: d("100"), sale: d("20"), benchmark: d("125") },
    range: { low: -0.01, middle: 0.0123456789, high: 12345678.9, historyYears: 3, window: 12 },
    switches: [{
      uuid: "u1",
      name: "Synthetic fund",
      value: d("1200"),
      taxNow: d("30"),
      costDifference: d("1.5"),
      breakEven: new Map([[5, d("0.0015")], [10, d("0.002")]]),
    }],
    sales: [{ uuid: "u1", name: "Synthetic fund", lots: [lot()], gain: d("-10"), tax: d("0"), offsets: [lot()] }],
    drags: [{
      uuid: "u1",
      name: "Synthetic fund",
      yearly: d("2.4"),
      byHorizon: new Map([[5, [d("1"), d("2"), d("3")]], [10, [d("-4"), d("5"), d("60.5")]]]),
    }],
    bets: {
      period: periodOf("ONE_YEAR"),
      rows: [row("core"), row("i:u1")],
      total: row("total"),
      betShare: d("0.6"),
      betExcess: d("-12"),
      coreExcess: d("-8"),
      uncompared: ["Synthetic other"],
      benchmarkMissing: false,
      coreNamed: true,
      coverage: d("0.9"),
      leftOut: new Map([["NO_PRICE", 1]]),
    },
  };
}

function attributes(id: string, country: string, sector: string): CompanyAttributes {
  const attribute = (value: string, source: "REGISTER" | "PROVIDER") => ({
    value,
    source,
    retrievedAt: "2026-01-16T12:00:00Z",
  });
  return {
    identity: company(id),
    country: attribute(country, "REGISTER"),
    currency: attribute("EUR", "PROVIDER"),
    sector: attribute(sector, "PROVIDER"),
    industry: null,
    marketCapMillions: null,
  };
}

function snapshot(): Snapshot {
  const all = [attributes("CO-A", "US", "Information Technology"), attributes("CO-B", "DE", "Financials")];
  return {
    ...emptySnapshot(),
    attributes: new Map(all.map((a) => [identifierKey(a.identity), a])),
    progress: { loaded: 2, total: 3, state: "LOADING", retryAt: "2026-01-17T12:30:00Z" },
  };
}

interface Look {
  readonly company: Model;
  readonly companies: readonly CompanyRow[];
}

async function look(withAttributes: boolean): Promise<Look> {
  const f = new PageFixture();
  await f.hold("direct", "Synthetic direct company", "EQUITY", "CO-A", 2, 100);
  await f.hold("small", "Synthetic small fund", "FUND", null, 1, 400);
  await f.hold("large", "Synthetic large fund", "FUND", null, 1, 600);
  await f.hold("empty", "Synthetic fund without data", "FUND", null, 1, 50);
  await f.holdWithoutPrice("unpriced", "Synthetic unpriced", "EQUITY", "CO-B", 3);
  const first = await f.instrument("first", "EQUITY", "CO-A", "Company A");
  const second = await f.instrument("second", "EQUITY", "CO-B", "Company B");
  const unknown = await f.instrument("unknown", null, null, "Unknown");
  f.composition("large", [f.row(first, "0.45"), f.row(second, "0.3"), f.row(unknown, "0.1")]);
  f.composition("small", [f.row(first, "0.4"), f.row(second, "0.35")]);
  const model = new LookThroughViewPresenter().present(
    f.result(),
    "COMPANY",
    withAttributes ? snapshot() : emptySnapshot(),
  );
  return { company: model, companies: model.rows.filter((r): r is CompanyRow => r.kind === "COMPANY") };
}

/** One case: the variants of the inputs of the four sections. */
export interface Case {
  readonly name: string;
  readonly performance: string;
  readonly signals: string;
  readonly strategy: string;
  readonly attributes: boolean;
  readonly budget: boolean;
  readonly cash: string | null;
}

export const CASES: readonly Case[] = [
  {
    name: "rich",
    performance: "rich",
    signals: "rich",
    strategy: "rich",
    attributes: true,
    budget: true,
    cash: "0.0123",
  },
  {
    name: "multi",
    performance: "multi",
    signals: "rich",
    strategy: "rich",
    attributes: false,
    budget: true,
    cash: null,
  },
  {
    name: "noBenchmark",
    performance: "noBenchmark",
    signals: "rich",
    strategy: "minimal",
    attributes: true,
    budget: false,
    cash: "0.5",
  },
  {
    name: "stale",
    performance: "stale",
    signals: "rich",
    strategy: "rich",
    attributes: true,
    budget: true,
    cash: null,
  },
  {
    name: "noTax",
    performance: "noTax",
    signals: "rich",
    strategy: "rich",
    attributes: false,
    budget: false,
    cash: null,
  },
  {
    name: "noTrades",
    performance: "noTrades",
    signals: "none",
    strategy: "none",
    attributes: false,
    budget: false,
    cash: null,
  },
  {
    name: "failed",
    performance: "failed",
    signals: "none",
    strategy: "none",
    attributes: true,
    budget: false,
    cash: null,
  },
  {
    name: "wide",
    performance: "multi",
    signals: "wide",
    strategy: "rich",
    attributes: false,
    budget: true,
    cash: "0.02",
  },
  {
    name: "reasonsNoKey",
    performance: "noKey",
    signals: "reasons",
    strategy: "minimal",
    attributes: false,
    budget: false,
    cash: null,
  },
  {
    name: "reasonsUnconfirmed",
    performance: "unconfirmed",
    signals: "reasons",
    strategy: "none",
    attributes: false,
    budget: false,
    cash: null,
  },
  {
    name: "reasonsCurrency",
    performance: "unknownCurrency",
    signals: "reasons",
    strategy: "none",
    attributes: false,
    budget: false,
    cash: null,
  },
  {
    name: "noPeriods",
    performance: "noPeriods",
    signals: "none",
    strategy: "none",
    attributes: false,
    budget: false,
    cash: null,
  },
  {
    name: "okNoComparison",
    performance: "okNoComparison",
    signals: "rich",
    strategy: "none",
    attributes: false,
    budget: false,
    cash: null,
  },
  {
    name: "reasonsUnavailable",
    performance: "unavailable",
    signals: "reasons",
    strategy: "none",
    attributes: false,
    budget: false,
    cash: null,
  },
];

/** The HTML of the four sections of a case, by section name. */
export async function render(c: Case): Promise<Record<string, string>> {
  const l = await look(c.attributes);
  const input = performance(c.performance);
  const sig = signals(c.signals);
  const perf = new PerformanceSection(input, sig, c.cash == null ? null : d(c.cash));
  const overview = new OverviewSection(perf, sig, l.company, l.companies, QUALITY_LINE);
  const strat = strategy(c.strategy);
  let budget: Budget | null = null;
  if (c.budget && input.benchmarks.length > 0) {
    const growth = input.growth.find((g) => g.kind === "SINCE_FIRST_TRADE")?.points ?? [];
    const largest = l.companies.find((x) => x.total.gt(0) && x.share != null);
    budget = riskBudget(
      growth,
      strat?.evidence.risk ?? null,
      largest == null ? null : { name: largest.label, share: largest.share! },
      { name: "Company A", share: d("0.4") },
      { drawdown: d("0.2"), trackingError: null, company: d("0.05") },
    );
  }
  return {
    overview: overview.html(),
    performance: perf.html(),
    strategy: new StrategySection(
      strat,
      input.reportingCurrency,
      overview.sinceFirstTradeLead(),
      input.comparisonStart,
      budget,
    )
      .html(),
    review: new ReviewSection(sig, input.reportingCurrency, input.benchmarkState, perf.soldDates()).html(),
  };
}
