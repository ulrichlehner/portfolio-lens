// Port of StrategyCheckTest: the scenarios of the strategy-check spec on invented figures.
import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import type { BeforeTax, TaxItem } from "../../src/core/benchmark_comparison.ts";
import { BenchmarkPrices } from "../../src/core/benchmark_prices.ts";
import { daysBetween, isAfter, plusMonths } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import type { Risk } from "../../src/core/monthly_returns.ts";
import { analyse, type PeriodResult } from "../../src/core/performance_analysis.ts";
import {
  assumedReturn,
  chainOf,
  type Cost,
  costOf,
  drags,
  evaluate,
  type Input,
  inputTaxStep,
  lotGain,
  openLots,
  type Range,
  sales,
  type Switch,
  switches,
  withBets,
} from "../../src/core/strategy_check.ts";
import type { TaxRate } from "../../src/core/tax_rate.ts";
import type { InstrumentPerformance, Trade } from "../../src/source/pp_model.ts";
import { assertDec } from "../support/decimal.ts";

// exactly four years: 1,461 days of 365.25
const OPENING = "2022-05-20";
const CLOSING = "2026-05-20";
const d = (value: string) => new Dec(value);
const zero = d("0");
const RATE: TaxRate = { rate: d("0.25"), set: true, name: null };
const assertNumber = (expected: string, actual: Dec | null | undefined) =>
  assertDec(actual!.toDecimalPlaces(6, Dec.ROUND_HALF_UP), expected, actual!.toFixed());

function item(
  uuid: string,
  value: string,
  realized: string,
  unrealized: string,
  fees: string,
  taxes = "0",
): InstrumentPerformance {
  return {
    uuid,
    name: "Synthetic " + uuid,
    currencyCode: "EUR",
    valuation: { shares: d("10"), openingValue: zero, closingValue: d(value), periodCostBasis: zero },
    gains: {
      realizedCapitalGains: d(realized),
      realizedCurrencyComponent: zero,
      unrealizedCapitalGains: d(unrealized),
      unrealizedCurrencyComponent: zero,
    },
    income: null,
    expenses: { fees: d(fees), taxes: d(taxes) },
    moneyWeighted: null,
    timeWeighted: null,
    risk: null,
  };
}

const lot = (uuid: string, start: string, entry: string, current: string): Trade => ({
  status: "open",
  direction: "long",
  instrumentUuid: uuid,
  instrumentName: "Synthetic " + uuid,
  start: start + "T00:00",
  end: null,
  shares: d("10"),
  entryValue: d(entry),
  exitValue: d(current),
  profitLoss: null,
  returnRate: null,
  holdingPeriodDays: 0,
});

function history(items: InstrumentPerformance[], trades: Trade[]): PeriodResult {
  return analyse(
    { kind: "SINCE_FIRST_TRADE", opening: OPENING, closing: CLOSING, available: true },
    {
      openingDate: OPENING,
      closingDate: CLOSING,
      reportingCurrency: "EUR",
      ttwror: d("0.2"),
      irr: null,
      breakdown: {
        openingValue: d("10000"),
        unrealizedCapitalGains: zero,
        realizedCapitalGains: zero,
        income: zero,
        fees: zero,
        taxes: zero,
        currencyGains: zero,
        netDeposits: zero,
        closingValue: d("10000"),
      },
    },
    { openingDate: OPENING, closingDate: CLOSING, reportingCurrency: "EUR", items },
    { reportingCurrency: "EUR", valuationDate: CLOSING, items: trades, warnings: [] },
    () => "OTHER",
  );
}

function input(
  items: InstrumentPerformance[],
  trades: Trade[],
  funds: Record<string, string | null>,
  securities: string,
  sinceFirst: BeforeTax | null = null,
  extra: Partial<Input> = {},
): Input {
  return {
    history: history(items, trades),
    trades,
    rate: RATE,
    funds: new Map(Object.entries(funds).map(([k, v]) => [k, v == null ? null : d(v)])),
    benchmarkTer: d("0.002"),
    monthly: null,
    prices: null,
    securitiesValue: d(securities),
    sinceFirst,
    comparisonStart: null,
    ...extra,
  };
}

const beforeTax = (
  value: string,
  earned: string,
  capital: string,
  taxesPaid: string,
  unrealized: string,
  items: TaxItem[],
): BeforeTax => ({
  beforeTax: d(value),
  earned: d(earned),
  capital: d(capital),
  comparedWeight: d(capital),
  totalWeight: d(capital),
  taxesPaid: d(taxesPaid),
  unrealized: d(unrealized),
  items,
  leftOut: new Map(),
});

Deno.test("StrategyCheckTest.testCostOfActivityHasThreeParts", () => {
  // spec "Three parts": fees 400 and extra taxes of 2,000 against the benchmark over 4 years, a fund of 50,000 that
  // costs 0.2 % a year more than the benchmark, securities of 80,000
  const fund = item("f-1", "50000", "8000", "0", "300");
  const share = item("s-1", "30000", "0", "0", "100");
  const sinceFirst = beforeTax("10000", "0", "80000", "2000", "0", []);
  const cost = costOf(input([fund, share], [], { "f-1": "0.004" }, "80000", sinceFirst));
  assertAlmostEquals(cost.years, 4.0, 1e-9);
  assertNumber("100", cost.fees);
  assertNumber("500", cost.taxes);
  assertNumber("100", cost.running);
  assertNumber("700", cost.total);
  assertEquals(cost.share.mul(100).toFixed(2, Dec.ROUND_HALF_UP), "0.88");
  assertEquals(cost.unknownTer, []);
});

Deno.test("StrategyCheckTest.testExtraTaxesFromTheComparisonStartUseTheShorterPeriodBasis", () => {
  // change comparison-start, D4: compared from 2024-05-20, two years before the closing; 8,000 earned in the window
  // against 6,000 for the benchmark; at 25 % that is 2,000 against 1,500, so 500 extra taxes over two years
  const sinceFirst = beforeTax("8000", "6000", "80000", "9999", "5000", [{
    taxes: d("9999"),
    base: d("3000"),
    unrealized: d("5000"),
  }]);
  const started = input([], [], {}, "80000", sinceFirst, { comparisonStart: "2024-05-20" });
  assertEquals(inputTaxStep(started), null);
  assertAlmostEquals(costOf(started).taxes.toNumber(), 500 / (730 / 365.25), 1e-6);
  assert(inputTaxStep(input([], [], {}, "80000", sinceFirst)) != null);
  // without a rate nothing extra
  assert(costOf({ ...started, rate: null }).taxes.isZero());
});

Deno.test("StrategyCheckTest.testFundFeesAYear", () => {
  // spec "Funds and shares": two funds of 50,000 at 0.4 % and 20,000 at 0.1 %, a share of 30,000; the benchmark's 0.2 %
  const cost = costOf(input(
    [item("f-1", "50000", "0", "0", "0"), item("f-2", "20000", "0", "0", "0"), item("s-1", "30000", "0", "0", "0")],
    [],
    { "f-1": "0.004", "f-2": "0.001" },
    "100000",
  ));
  assertNumber("220", cost.funds!.portfolio);
  assertNumber("200", cost.funds!.benchmark);
  assertEquals(cost.funds!.unknown, []);
});

Deno.test("StrategyCheckTest.testFundFeesNameUnknownFunds", () => {
  const cost = costOf(input(
    [item("f-1", "50000", "0", "0", "0"), item("f-2", "20000", "0", "0", "0")],
    [],
    { "f-1": "0.004", "f-2": null },
    "70000",
  ));
  assertNumber("200", cost.funds!.portfolio);
  assertEquals(cost.funds!.unknown, ["Synthetic f-2"]);
  // spec "One fund unknown" (change add-new-page-try-view)
  assertEquals(cost.ters.length, 1);
  assertEquals(cost.ters[0].uuid, "f-1");
  assertNumber("0.004", cost.ters[0].ter);
});

Deno.test("StrategyCheckTest.testUnknownTerIsNamedAndLeftOut", () => {
  const cost = costOf(input([item("f-1", "50000", "0", "0", "0")], [], { "f-1": null }, "50000"));
  assertNumber("0", cost.running);
  assertEquals(cost.unknownTer, ["Synthetic f-1"]);
  // without the benchmark's TER no fund fees and every fund unknown
  const noBenchmark = costOf(
    input([item("f-1", "50000", "0", "0", "0")], [], { "f-1": "0.004" }, "0", null, { benchmarkTer: null }),
  );
  assertEquals(noBenchmark.funds, null);
  assertEquals(noBenchmark.unknownTer, ["Synthetic f-1"]);
  assertNumber("0", noBenchmark.share);
});

const cost400: Cost = {
  fees: d("100"),
  taxes: d("200"),
  running: d("100"),
  total: d("400"),
  share: d("0.005"),
  unknownTer: [],
  years: 4,
  funds: null,
  ters: [],
};

Deno.test("StrategyCheckTest.testChainFromBeforeCostsToAfterTaxes", () => {
  // spec "Excess before costs": mean excess before taxes +0.6 %, fees 0.125 %, running costs 0.125 %, extra taxes 0.25 %
  const risk: Risk = {
    months: 60,
    meanExcess: 0.006,
    trackingError: 0.03,
    informationRatio: 0.2,
    beta: 1.0,
    alpha: 0.006,
    exposure: 0,
    yearsNeeded: 96.0,
    residualRisk: 0,
    alphaYearsNeeded: null,
  };
  const chain = chainOf(cost400, { years: [], months: 60, risk }, d("80000"))!;
  assertAlmostEquals(chain.beforeCosts, 0.0085, 1e-9);
  assertAlmostEquals(chain.beforeTax, 0.006, 1e-9);
  assertAlmostEquals(chain.afterTax, 0.0035, 1e-9);
});

Deno.test("StrategyCheckTest.testNoChainWithoutTheMeasures", () => {
  assertEquals(chainOf(cost400, { years: [], months: 20, risk: null }, d("80000")), null);
});

const middle = (r: number): Range => ({ low: r - 0.05, middle: r, high: r + 0.05, historyYears: 20, window: 5 });

function onlySwitch(i: Input, range: Range | null): Switch {
  const all = switches(i, range);
  assertEquals(all.length, 1);
  return all[0];
}

Deno.test("StrategyCheckTest.testBreakEvenOfKeepingAFund", () => {
  // spec "Break-even": 20,000 with 4,000 unrealized gains at 25 %, TER 0.6 % against 0.2 %, middle return 6 %
  const s = onlySwitch(input([item("f-1", "20000", "0", "4000", "0")], [], { "f-1": "0.006" }, "20000"), middle(0.06));
  assertNumber("1000", s.taxNow);
  assertNumber("0.004", s.costDifference);
  assertNumber("-0.002693", s.breakEven.get(5));
  assertNumber("-0.002364", s.breakEven.get(10));
});

Deno.test("StrategyCheckTest.testBreakEvenInAFlatMarketIsZero", () => {
  // spec "Flat benchmark": keeping only postpones the tax
  const s = onlySwitch(input([item("f-1", "20000", "0", "4000", "0")], [], { "f-1": "0.006" }, "20000"), middle(0.0));
  assertNumber("1000", s.taxNow);
  assertNumber("0", s.breakEven.get(5));
  assertNumber("0", s.breakEven.get(10));
});

Deno.test("StrategyCheckTest.testBreakEvenWithoutARangeAssumesZero", () => {
  // spec "No return range": 0 % is assumed
  assertEquals(assumedReturn(null), 0.0);
  assertAlmostEquals(assumedReturn(middle(0.06)), 0.06, 1e-12);
  const s = onlySwitch(input([item("f-1", "20000", "0", "4000", "0")], [], { "f-1": "0.006" }, "20000"), null);
  assertNumber("0", s.breakEven.get(5));
  assertNumber("0", s.breakEven.get(10));
});

Deno.test("StrategyCheckTest.testSwitchTaxLessTaxPrepaidOnDeemedIncome", () => {
  // spec "Tax prepaid on deemed income": 1,000 unrealized at 27.5 %, 150 paid without a sale or dividend
  const i = input([item("f-1", "10000", "0", "1000", "0", "150")], [], { "f-1": "0.006" }, "10000", null, {
    rate: { rate: d("0.275"), set: true, name: null },
  });
  assertNumber("125", onlySwitch(i, middle(0.06)).taxNow);
});

Deno.test("StrategyCheckTest.testNoGainToTax", () => {
  // spec "No gain to tax": no tax now, so keeping and switching are equal at the benchmark's return
  const s = onlySwitch(input([item("f-1", "20000", "0", "-500", "0")], [], { "f-1": "0.006" }, "20000"), middle(0.06));
  assertNumber("0", s.taxNow);
  assertNumber("0", s.breakEven.get(5));
  assertNumber("0", s.breakEven.get(10));
});

Deno.test("StrategyCheckTest.testSaleShowsTaxAndOffsettingLosses", () => {
  // spec "Gain and offsetting losses": a gain of 3,000 over two lots, another position with lots at a loss of 800
  const trades = [
    lot("a", "2024-03-01", "4000", "5000"),
    lot("a", "2023-01-10", "5000", "7000"),
    lot("b", "2023-06-01", "3000", "2500"),
    lot("b", "2024-06-01", "2000", "1700"),
    lot("c", "2024-01-01", "1000", "1200"),
  ];
  const all = sales(input([], trades, {}, "17400"), openLots(trades));
  const a = all.find((s) => s.uuid === "a")!;
  assertEquals(a.lots.map((l) => l.start), ["2023-01-10", "2024-03-01"]);
  assertNumber("3000", a.gain);
  assertNumber("750", a.tax);
  assertNumber("-800", a.offsets.reduce((sum, l) => sum.plus(lotGain(l)), zero));
  // a position at a loss has no tax and no offsets
  const b = all.find((s) => s.uuid === "b")!;
  assertNumber("0", b.tax);
  assertEquals(b.offsets, []);
});

Deno.test("StrategyCheckTest.testCostDragUsesTheBenchmarksRange", () => {
  // ten years of a benchmark that grows 5 % a year: every rolling window returns 5 %
  const series: Record<string, Dec> = {};
  for (let day = "2016-01-01"; !isAfter(day, "2026-01-01"); day = plusMonths(day, 1)) {
    series[day] = new Dec(String(100 * Math.pow(1.05, daysBetween("2016-01-01", day) / 365.25)));
  }
  const prices = new BenchmarkPrices(series, "EUR", "EUR", {});
  const result = evaluate(
    input([item("f-1", "10000", "0", "0", "0")], [], { "f-1": "0.01" }, "10000", null, { prices }),
  );
  const range = result.range!;
  assertAlmostEquals(range.middle, 0.05, 0.001);
  assertEquals(range.historyYears, 10);
  assertEquals(range.window, 5);
  const ds = drags(input([item("f-1", "10000", "0", "0", "0")], [], { "f-1": "0.01" }, "10000"), range);
  assertNumber("100", ds[0].yearly);
  // 10,000 x (1.05^5 - 1.04^5)
  const expected = 10000 * (Math.pow(1 + range.middle, 5) - Math.pow(1 + range.middle - 0.01, 5));
  assertAlmostEquals(ds[0].byHorizon.get(5)![1].toNumber(), expected, 0.01);
  assertEquals(result.drags.length, 1);
  // without monthly returns no evidence
  assertEquals(result.evidence.months, 0);
  assertEquals(withBets(result, null).bets, null);
});

Deno.test("strategy check: no range from a short or thin history", () => {
  const two = new BenchmarkPrices({ "2024-01-01": d("100"), "2026-01-01": d("110") }, "EUR", "EUR", {});
  assertEquals(evaluate(input([], [], {}, "0", null, { prices: two })).range, null);
  const thin = new BenchmarkPrices({ "2020-01-01": d("100"), "2026-01-01": d("110") }, "EUR", "EUR", {});
  assertEquals(evaluate(input([], [], {}, "0", null, { prices: thin })).range, null);
  const none = new BenchmarkPrices({}, "EUR", "EUR", {});
  assertEquals(evaluate(input([], [], {}, "0", null, { prices: none })).range, null);
  // a break-even where keeping can never catch up
  const s = onlySwitch(input([item("f-1", "100", "0", "1000", "0")], [], { "f-1": "0.006" }, "100"), middle(0.5));
  assertNumber("-1.5", s.breakEven.get(5));
});
