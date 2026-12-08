// A synthetic page input for the page data tests: held funds with compositions, company attributes, a benchmark
// look-through, a performance input with gold, growth and stretches, review signals of every subject, a strategy result
// with a scoreboard, limits and the data status. Literal data wherever the value is only read, so that every part of the
// page data is written.
import type { CompanyAttributes } from "../../src/core/company_attributes.ts";
import { emptySnapshot, type Snapshot } from "../../src/core/company_enrichment_service.ts";
import { Dec } from "../../src/core/decimal.ts";
import { FundOverlap } from "../../src/core/fund_overlap.ts";
import { type Identifier, identifier } from "../../src/core/instrument_evidence.ts";
import { identifierKey } from "../../src/core/look_through_result.ts";
import { money } from "../../src/core/money.ts";
import type { InstrumentResult } from "../../src/core/performance_analysis.ts";
import type { Result as SignalsResult } from "../../src/core/review_signals.ts";
import type { StrategyResult } from "../../src/core/strategy_check.ts";
import { present as presentStatus } from "../../src/page/look_through_data_status.ts";
import type { PageInput } from "../../src/page/page_input.ts";
import type { PerformanceInput } from "../../src/page/performance_input.ts";
import { CLOCK, PageFixture, withData, withoutComposition } from "./page_fixture.ts";
import { beforeTax, comparison, okInput, periodOf, resultOf } from "./performance_fixture.ts";

const RETRIEVED = "2026-01-16T12:00:00Z";
const dec = (text: string) => new Dec(text);

export const company = (id: string): Identifier => identifier("synthetic:company", id);

function attributes(
  id: string,
  country: string | null,
  sector: string | null,
  industry: string | null = null,
): CompanyAttributes {
  const attribute = (value: string | null, source: "REGISTER" | "PROVIDER") =>
    value == null ? null : { value, source, retrievedAt: RETRIEVED };
  return {
    identity: company(id),
    country: attribute(country, "REGISTER"),
    currency: attribute("EUR", "PROVIDER"),
    sector: attribute(sector, "PROVIDER"),
    industry: attribute(industry, "PROVIDER"),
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

const instrumentResult = (): InstrumentResult => {
  const period = periodOf("SINCE_FIRST_TRADE");
  const dummy = resultOf(period).performance;
  return {
    performance: {
      uuid: "00000000-0000-4000-8000-000000000001",
      name: "Synthetic fund",
      currencyCode: "EUR",
      valuation: {
        shares: dec("11"),
        openingValue: dec("1000.50"),
        closingValue: dec("1200"),
        periodCostBasis: dec("900"),
      },
      gains: {
        realizedCapitalGains: dec("10"),
        realizedCurrencyComponent: dec("0"),
        unrealizedCapitalGains: dec("300"),
        unrealizedCurrencyComponent: dec("-1.5"),
      },
      income: { dividends: dec("12.25"), dividendCount: 2, lastDividend: "2025-12-01" },
      expenses: { fees: dec("1.5"), taxes: dec("2.5") },
      moneyWeighted: { irr: dec("0.0712") },
      timeWeighted: { ttwror: dec("0.08"), ttwrorAnnualized: null },
      risk: {
        volatility: dec("0.12"),
        semiVolatility: null,
        maxDrawdown: dec("-0.2"),
        longestDrawdownDays: 40,
      },
    },
    kind: "FUND",
    contribution: dec("300.7"),
    currencyPart: dec("-1.5"),
    annualizedReturn: dec("0.0000001"),
    holdingWindow: { start: "2023-03-06", end: "2026-01-15" },
    shortHolding: false,
    incomplete: false,
    lots: [{
      instrumentUuid: "00000000-0000-4000-8000-000000000001",
      start: "2023-03-06",
      end: "2026-01-15",
      startedInPeriod: true,
      open: true,
      shares: dec("11"),
      capital: dec("840"),
      exclusion: null,
    }, {
      instrumentUuid: "00000000-0000-4000-8000-000000000001",
      start: "2025-06-06",
      end: "2026-01-15",
      startedInPeriod: false,
      open: false,
      shares: dec("1.5"),
      capital: null,
      exclusion: "NO_ENTRY_VALUE",
    }],
    trades: [{
      status: "open",
      direction: "long",
      instrumentUuid: "00000000-0000-4000-8000-000000000001",
      instrumentName: "Synthetic fund",
      start: "2023-03-06T00:00",
      end: null,
      shares: dec("11"),
      entryValue: dec("840"),
      exitValue: dec("831.6"),
      profitLoss: dec("-8.4"),
      returnRate: dec("-0.01"),
      holdingPeriodDays: 1232,
    }, {
      status: "closed",
      direction: "short",
      instrumentUuid: "00000000-0000-4000-8000-000000000001",
      instrumentName: "Synthetic fund",
      start: "2024-01-02T09:30:15",
      end: "2024-02-03T10:00:00.5",
      shares: dec("2"),
      entryValue: null,
      exitValue: null,
      profitLoss: null,
      returnRate: null,
      holdingPeriodDays: 32,
    }],
  } satisfies InstrumentResult & { readonly performance: { readonly name: string } } & Record<never, typeof dummy>;
};

function performance(): PerformanceInput {
  const since = periodOf("SINCE_FIRST_TRADE");
  const year = periodOf("ONE_YEAR");
  const base = okInput({
    taxRate: { rate: dec("0.25"), set: true, name: "Synthetic rate" },
    benchmarkName: "Synthetic benchmark",
    valuationDate: "2026-01-15",
    comparisonStart: "2021-01-01",
    trackingError: 0.0123,
    openLots: [{
      instrumentUuid: "00000000-0000-4000-8000-000000000001",
      instrumentName: "Synthetic fund",
      start: "2025-06-06",
      shares: dec("1.5"),
      entryValue: dec("100"),
      currentValue: dec("90"),
      lotReturn: dec("-0.1"),
      benchmarkReturn: dec("0.02"),
      excessReturn: null,
      moneyDifference: dec("-12"),
      shortHolding: true,
    }],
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
    stretches: [{
      kind: "SINCE_FIRST_TRADE",
      stretches: [
        { kind: "YEAR", opening: "2025-01-01", closing: "2025-12-31", difference: dec("-120.5"), partial: false },
        { kind: "QUARTER", opening: "2025-12-31", closing: "2026-01-15", difference: dec("10"), partial: true },
      ],
    }],
  });
  const first = resultOf(since);
  const results = [{
    ...first,
    instruments: [instrumentResult()],
    kinds: [{ kind: "FUND" as const, contribution: dec("300.7"), currencyPart: dec("-1.5"), instruments: 1 }],
  }, resultOf(year)];
  // a period without a result: the facts of a period on no capital would divide by zero, in Java as well
  const noCapital = { ...comparison(periodOf("THREE_YEARS")), beforeTax: { ...beforeTax(), capital: dec("0") } };
  return { ...base, results, benchmarks: [comparison(since), noCapital] };
}

function signals(): SignalsResult {
  const measure = (metric: "EXCESS_RETURN" | "OVERLAP", value: string, extra = {}) => ({
    metric,
    value: dec(value),
    period: null,
    window: null,
    label: null,
    ...extra,
  });
  const signal = (
    kind: SignalsResult["kinds"][number]["kind"],
    subject: SignalsResult["kinds"][number]["signals"][number]["subject"],
  ) => ({
    kind,
    subject,
    measures: [
      measure("EXCESS_RETURN", "-0.05", { period: "ONE_YEAR", window: { start: "2025-01-15", end: "2026-01-15" } }),
      measure("OVERLAP", "0.7", { label: "x" }),
    ],
    threshold: dec("0.03"),
    ordering: dec("-0.05"),
  });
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
          shares: dec("1.5"),
        })],
      },
      { kind: "RETURN_FOR_RISK", reason: "NO_BENCHMARK", signals: [] },
    ],
    leftOut: new Map([["SHORT_HOLDING", 2], ["RECENT_LOT", 1]]),
  };
}

function strategy(): StrategyResult {
  const lot = {
    uuid: "u1",
    name: "Synthetic fund",
    start: "2025-06-06",
    shares: dec("1.5"),
    entry: dec("100"),
    current: dec("90"),
  };
  const row = (key: string) => ({
    key,
    label: key === "total" ? "" : "Synthetic",
    core: key === "core",
    members: [{ name: "Synthetic fund", overlap: dec("0.5") }, { name: "Other", overlap: null }],
    share: dec("0.4"),
    firstHeld: "2023-03-06",
    moneyExcess: dec("-20"),
    perYear: key === "total" ? null : dec("-5"),
    sold: false,
    verdict: key === "total" ? null : { kind: "LUCK" as const, months: 40, yearsNeeded: 12.5 },
  });
  return {
    cost: {
      fees: dec("12"),
      taxes: dec("30"),
      running: dec("20"),
      total: dec("62"),
      share: dec("0.01"),
      unknownTer: ["Synthetic unknown"],
      years: 2.75,
      funds: { portfolio: dec("0.002"), benchmark: dec("0.0007"), unknown: [] },
      ters: [{ uuid: "u1", name: "Synthetic fund", ter: dec("0.002") }],
    },
    evidence: {
      years: [{ year: 2025, portfolio: dec("0.08"), benchmark: dec("0.09") }],
      months: 40,
      risk: {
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
      },
    },
    chain: { beforeCosts: 0.1, fees: 0.001, running: 0.002, beforeTax: 0.097, taxes: 0.02, afterTax: 0.077 },
    taxStep: { before: dec("-500"), paid: dec("100"), sale: dec("20"), benchmark: dec("125") },
    range: { low: -0.01, middle: 0.0123456789, high: 12345678.9, historyYears: 3, window: 12 },
    switches: [{
      uuid: "u1",
      name: "Synthetic fund",
      value: dec("1200"),
      taxNow: dec("30"),
      costDifference: dec("1.5"),
      breakEven: new Map([[5, dec("0.0015")], [10, dec("0.002")]]),
    }],
    sales: [{ uuid: "u1", name: "Synthetic fund", lots: [lot], gain: dec("-10"), tax: dec("0"), offsets: [lot] }],
    drags: [{
      uuid: "u1",
      name: "Synthetic fund",
      yearly: dec("2.4"),
      byHorizon: new Map([[5, [dec("1"), dec("2")]]]),
    }],
    bets: {
      period: periodOf("ONE_YEAR"),
      rows: [row("core"), row("i:u1")],
      total: row("total"),
      betShare: dec("0.6"),
      betExcess: dec("-12"),
      coreExcess: dec("-8"),
      uncompared: ["Synthetic other"],
      benchmarkMissing: false,
      coreNamed: true,
      coverage: dec("0.9"),
      leftOut: new Map([["NO_PRICE", 1]]),
    },
  };
}

/** A page input with every part of the page data filled. */
export async function richPageInput(overrides: Partial<PageInput> = {}): Promise<PageInput> {
  const f = new PageFixture();
  await f.hold("direct", "Synthetic direct company", "EQUITY", "CO-A", 2, 100);
  const small = await f.hold("small", "Synthetic small fund", "FUND", null, 1, 400);
  const large = await f.hold("large", "Synthetic large fund", "FUND", null, 1, 600);
  const noData = await f.hold("empty", "Synthetic fund without data", "FUND", null, 1, 50);
  await f.holdWithoutPrice("unpriced", "Synthetic unpriced", "EQUITY", "CO-B", 3);
  const first = await f.instrument("first", "EQUITY", "CO-A", "Company A");
  const second = await f.instrument("second", "EQUITY", "CO-B", "Company B");
  const unknown = await f.instrument("unknown", null, null, "Unknown");
  f.composition("large", [f.row(first, "0.45"), f.row(second, "0.3"), f.row(unknown, "0.1")]);
  f.composition("small", [f.row(first, "0.4"), f.row(second, "0.35")]);
  const result = f.result();

  const bench = new PageFixture();
  await bench.hold("fund", "Synthetic benchmark fund", "FUND", null, 1, 100);
  const a = await bench.instrument("first", "EQUITY", "CO-A", "Company A");
  const b = await bench.instrument("second", "EQUITY", "CO-B", "Company B");
  bench.composition("fund", [bench.row(a, "0.4"), bench.row(b, "0.6")]);

  const input: PageInput = {
    generatedAt: "2026-01-17T12:00:00Z",
    zone: "UTC",
    fileLabel: "synthetic.xml",
    result,
    attributes: snapshot(),
    dataStatus: presentStatus(CLOCK, {
      storeState: "SESSION_ONLY",
      effectiveMode: { mode: "SESSION_ONLY", reason: "POLICY_UNVERIFIED" },
    }, []),
    banner: "UNCONFIRMED",
    provider: "ENABLED",
    overlap: FundOverlap.of(result),
    accountCash: money("EUR", 50050),
    unsupportedHoldingTypes: ["crypto-wallet"],
    pendingLookups: 3,
    nextAttempt: "2026-01-17T13:00:00Z",
    version: "9.9.9",
    budget: { used: 16, capacity: 20000, windowSeconds: 86400, oldestExpiresAt: "2026-01-18T08:00:00Z" },
    performance: performance(),
    signals: signals(),
    strategy: strategy(),
    limits: { drawdown: dec("0.2"), trackingError: null, company: dec("0.05") },
    benchmarkLeader: { name: "Company A", share: dec("0.4") },
    benchmark: bench.result(),
  };
  const rows = [withData(small), withData(large), withoutComposition(noData)];
  const status = presentStatus(CLOCK, {
    storeState: "SESSION_ONLY",
    effectiveMode: { mode: "SESSION_ONLY", reason: "POLICY_UNVERIFIED" },
  }, []);
  return { ...input, dataStatus: { ...status, funds: rows }, ...overrides };
}
