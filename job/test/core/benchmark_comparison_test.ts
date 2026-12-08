// Port of BenchmarkComparisonTest: the scenarios of the benchmark-comparison spec on invented figures. Its tax rate
// test is in tax_rate_test.ts.
import { assert, assertAlmostEquals, assertEquals, assertFalse, assertThrows } from "@std/assert";
import {
  afterTax,
  afterTaxBenchmarkReturn,
  afterTaxDifference,
  afterTaxPortfolioReturn,
  type BeforeTax,
  benchmarkReturn,
  compare,
  comparedInFull,
  coverage,
  difference,
  instrumentBenchmark,
  openLots,
  portfolioReturn,
  since,
  type TaxItem,
  taxStep,
  taxStepAfter,
  taxStepExtra,
} from "../../src/core/benchmark_comparison.ts";
import { BenchmarkPrices } from "../../src/core/benchmark_prices.ts";
import { Dec } from "../../src/core/decimal.ts";
import { MonthlyReturns } from "../../src/core/monthly_returns.ts";
import { analyse, type InstrumentResult, type PeriodResult } from "../../src/core/performance_analysis.ts";
import type { Period } from "../../src/core/performance_periods.ts";
import type { InstrumentPerformance, Performance, Trade, Trades } from "../../src/source/pp_model.ts";
import { assertDec } from "../support/decimal.ts";

const OPENING = "2025-12-31";
const CLOSING = "2026-05-20";
const YTD: Period = { kind: "YEAR_TO_DATE", opening: OPENING, closing: CLOSING, available: true };
const d = (value: string) => new Dec(value);
const zero = d("0");

function assertNumber(expected: string, actual: Dec | null) {
  assert(actual != null, `expected ${expected}, found nothing`);
  assertDec(actual, expected);
}

const prices = (series: Record<string, string>) =>
  new BenchmarkPrices(Object.fromEntries(Object.entries(series).map(([k, v]) => [k, d(v)])), "EUR", "EUR", {});

function breakdown(opening: string, taxes: string, closing: string) {
  return {
    openingValue: d(opening),
    unrealizedCapitalGains: zero,
    realizedCapitalGains: zero,
    income: zero,
    fees: zero,
    taxes: d(taxes),
    currencyGains: zero,
    netDeposits: zero,
    closingValue: d(closing),
  };
}

const performanceOf = (ttwror: string, opening = "10000", taxes = "0", closing = "10000"): Performance => ({
  openingDate: OPENING,
  closingDate: CLOSING,
  reportingCurrency: "EUR",
  ttwror: d(ttwror),
  irr: null,
  breakdown: breakdown(opening, taxes, closing),
});

function itemOf(
  uuid: string,
  opening: string,
  closing: string,
  unrealized: string,
  ttwror: string,
  dividends: string | null,
  taxes: string | null,
): InstrumentPerformance {
  return {
    uuid,
    name: "Name " + uuid,
    currencyCode: "EUR",
    valuation: { shares: d("50"), openingValue: d(opening), closingValue: d(closing), periodCostBasis: zero },
    gains: {
      realizedCapitalGains: zero,
      realizedCurrencyComponent: zero,
      unrealizedCapitalGains: d(unrealized),
      unrealizedCurrencyComponent: zero,
    },
    income: dividends == null ? null : { dividends: d(dividends), dividendCount: 1, lastDividend: null },
    expenses: taxes == null ? null : { fees: zero, taxes: d(taxes) },
    moneyWeighted: null,
    timeWeighted: { ttwror: d(ttwror), ttwrorAnnualized: null },
    risk: null,
  };
}

const item = (uuid: string, unrealized: string, ttwror: string) =>
  itemOf(uuid, "0", "5300", unrealized, ttwror, null, null);
/** An instrument with gains and taxes; its contribution is gains less taxes. */
const taxed = (uuid: string, unrealized: string, taxes: string) =>
  itemOf(uuid, "0", "5300", unrealized, "0.06", null, taxes);
/** An instrument held at the opening with the given values, gains, dividends and taxes. */
const held = (uuid: string, opening: string, closing: string, unrealized: string, dividends: string, taxes: string) =>
  itemOf(uuid, opening, closing, unrealized, "0.06", dividends, taxes);

function trade(
  status: string,
  direction: string,
  uuid: string,
  start: string,
  end: string | null,
  shares: string,
  entry: string | null,
  exit: string | null,
): Trade {
  return {
    status,
    direction,
    instrumentUuid: uuid,
    instrumentName: "Name " + uuid,
    start: start + "T00:00",
    end: end == null ? null : end + "T00:00",
    shares: d(shares),
    entryValue: entry == null ? null : d(entry),
    exitValue: exit == null ? null : d(exit),
    profitLoss: null,
    returnRate: null,
    holdingPeriodDays: 0,
  };
}

const lot = (uuid: string, start: string, entry: string | null, exit: string | null) =>
  trade("open", "long", uuid, start, null, "50", entry, exit);
const trades = (...items: Trade[]): Trades => ({
  reportingCurrency: "EUR",
  valuationDate: CLOSING,
  items,
  warnings: [],
});

const analyseWith = (performance: Performance, items: InstrumentPerformance[], ...lots: Trade[]): PeriodResult =>
  analyse(
    YTD,
    performance,
    { openingDate: OPENING, closingDate: CLOSING, reportingCurrency: "EUR", items },
    trades(...lots),
    () => "OTHER",
  );
const analyseOne = (ttwror: string, it: InstrumentPerformance, ...lots: Trade[]) =>
  analyseWith(performanceOf(ttwror), [it], ...lots);
const analyseAll = (items: InstrumentPerformance[], ...lots: Trade[]) =>
  analyseWith(performanceOf("0.05"), items, ...lots);

/** Weighed by the capital itself, with nothing left out by reason. */
const beforeTaxOf = (
  beforeTax: string,
  earned: string,
  capital: string,
  totalWeight: string,
  taxesPaid: string,
  unrealized: string,
  items: TaxItem[],
): BeforeTax => ({
  beforeTax: d(beforeTax),
  earned: d(earned),
  capital: d(capital),
  comparedWeight: d(capital),
  totalWeight: d(totalWeight),
  taxesPaid: d(taxesPaid),
  unrealized: d(unrealized),
  items,
  leftOut: new Map(),
});
const taxItem = (taxes: string, base: string, unrealized: string): TaxItem => ({
  taxes: d(taxes),
  base: d(base),
  unrealized: d(unrealized),
});

Deno.test("BenchmarkComparisonTest.testPortfolioAheadBy1Point5Points", () => {
  const result = compare(
    analyseOne("0.09", item("u-1", "0", "0.09"), lot("u-1", "2026-02-10", "5000", "5300")),
    prices({ [OPENING]: "100", [CLOSING]: "107.5" }),
  );
  assertNumber("0.075", result.benchmarkReturn);
  assertNumber("0.015", result.excess);
});

Deno.test("BenchmarkComparisonTest.testPositionBoughtDuringThePeriodUsesTheDayBeforeThePurchase", () => {
  const series = prices({ [OPENING]: "50", "2026-02-09": "100", "2026-02-10": "101", [CLOSING]: "109" });
  const result = compare(
    analyseOne("0.05", item("u-1", "300", "0.06"), lot("u-1", "2026-02-10", "5000", "5300")),
    series,
  );
  const instrument = result.instruments[0];
  // from 2026-02-09, not from the start of the year
  assertNumber("0.09", instrument.benchmarkReturn);
  assertNumber("-0.03", instrument.excessReturn);
  // 300 earned, 5000 x 9 % = 450 in the benchmark
  assertNumber("-150", instrument.moneyExcess);
  assertFalse(instrument.partial);
});

Deno.test("BenchmarkComparisonTest.testLotCarriedIntoThePeriodStartsAtTheOpeningDate", () => {
  const series = prices({ [OPENING]: "100", [CLOSING]: "110" });
  const carried = trade("open", "long", "u-1", "2025-06-01", null, "50", "4000", "5300");
  const result = compare(analyseOne("0.05", item("u-1", "300", "0.06"), carried), series);
  assertNumber("0.1", result.instruments[0].benchmarkReturn);
  // capital is the opening value, which the invented item reports as 0: 300 - 0 x 10 %
  assertNumber("300", result.instruments[0].moneyExcess);
});

Deno.test("BenchmarkComparisonTest.testWindowBeforeHistoryIsNotAvailableAndNeverZero", () => {
  const series = prices({ "2026-03-02": "100", [CLOSING]: "110" });
  const result = compare(
    analyseOne("0.05", item("u-1", "300", "0.06"), lot("u-1", "2026-02-10", "5000", "5300")),
    series,
  );
  assertEquals(result.benchmarkReturn, null);
  assertEquals(result.excess, null);
  assertEquals(result.instruments[0].benchmarkReturn, null);
  assertEquals(result.instruments[0].moneyExcess, null);
});

Deno.test("BenchmarkComparisonTest.testOneUndefinedLotMakesTheMoneyExcessPartial", () => {
  // the first lot starts before the history, the second inside it
  const series = prices({ "2026-02-20": "100", [CLOSING]: "110" });
  const result = compare(
    analyseOne(
      "0.05",
      item("u-1", "300", "0.06"),
      lot("u-1", "2026-02-10", "5000", "5300"),
      lot("u-1", "2026-02-25", "1000", "1100"),
    ),
    series,
  );
  const instrument = result.instruments[0];
  assert(instrument.partial);
  // only the second lot is compared: 300 - 1000 x 10 %
  assertNumber("200", instrument.moneyExcess);
});

Deno.test("BenchmarkComparisonTest.testOpenLotBehindTheBenchmark", () => {
  const series = prices({ "2026-01-01": "100", [CLOSING]: "131" });
  const lots = openLots(trades(lot("u-1", "2026-01-02", "1000", "1140")), series, CLOSING);
  assertEquals(lots.length, 1);
  assertNumber("0.14", lots[0].lotReturn);
  assertNumber("0.31", lots[0].benchmarkReturn);
  assertNumber("-0.17", lots[0].excessReturn);
  assertNumber("-170", lots[0].moneyDifference);
  assertFalse(lots[0].shortHolding);
});

Deno.test("BenchmarkComparisonTest.testShortHoldingAndLeftOutLots", () => {
  const series = prices({ "2026-05-01": "100", [CLOSING]: "101" });
  const closed = trade("closed", "long", "u-2", "2026-01-05", "2026-03-05", "1", "10", "11");
  const shortTrade = trade("open", "short", "u-3", "2026-05-05", null, "1", null, null);
  const noEntry = lot("u-4", "2026-05-05", null, "100");
  const noExit = lot("u-5", "2026-05-05", "100", null);
  const zeroEntry = lot("u-6", "2026-05-05", "0", "100");
  const later = lot("u-7", "2026-06-05", "100", "100");
  const recent = lot("u-1", "2026-05-10", "1000", "1010");
  const lots = openLots(trades(closed, shortTrade, noEntry, noExit, zeroEntry, later, recent), series, CLOSING);
  assertEquals(lots.length, 1);
  assert(lots[0].shortHolding);
});

Deno.test("BenchmarkComparisonTest.testOpenLotWithoutBenchmarkReturn", () => {
  const lot0 = openLots(trades(lot("u-1", "2026-01-02", "1000", "1140")), prices({}), CLOSING)[0];
  assertEquals(lot0.benchmarkReturn, null);
  assertEquals(lot0.moneyDifference, null);
});

Deno.test("BenchmarkComparisonTest.testMoneyExcessIsBeforeTaxes", () => {
  // spec scenario "Money excess": contribution 300 after taxes of 40, the benchmark would have earned 450
  const series = prices({ "2026-02-09": "100", [CLOSING]: "109" });
  const result = compare(analyseAll([taxed("u-1", "340", "40")], lot("u-1", "2026-02-10", "5000", "5300")), series);
  const instrument = result.instruments[0];
  assertNumber("340", instrument.beforeTax);
  assertNumber("450", instrument.earned);
  assertNumber("-110", instrument.moneyExcess);
  assert(comparedInFull(instrument));
});

Deno.test("BenchmarkComparisonTest.testPortfolioBeforeTaxesAgainstTheMirroredAccount", () => {
  // spec scenario "Behind before taxes": worth 70,000 at the opening, 6,000 earned after taxes of 900, the account
  // would have earned 7,400
  const series = prices({ [OPENING]: "100", [CLOSING]: "110.5714285714" });
  const result = compare(
    analyseAll(
      [held("u-1", "50000", "54500", "4500", "0", "600"), held("u-2", "20000", "22400", "2400", "0", "300")],
      lot("u-1", "2025-05-02", "45000", "54500"),
      lot("u-2", "2025-05-02", "18000", "22400"),
    ),
    series,
  );
  const b = result.beforeTax!;
  assertNumber("6900", b.beforeTax);
  assertNumber("70000", b.capital);
  assertAlmostEquals(difference(b).toNumber(), -500, 0.01);
  assertAlmostEquals(portfolioReturn(b).toNumber(), 0.0986, 0.00005);
  assertAlmostEquals(benchmarkReturn(b).toNumber(), 0.1057, 0.00005);
  assertNumber("1", coverage(b));
  assertEquals(b.leftOut.size, 0);
});

Deno.test("BenchmarkComparisonTest.testInstrumentWithAPurchaseWithoutValueDoesNotCount", () => {
  // spec scenario "Instrument with a lot that cannot be compared": u-2 has a purchase without a value
  const series = prices({ [OPENING]: "100", "2026-02-25": "104", [CLOSING]: "110" });
  const result = compare(
    analyseAll(
      [held("u-1", "1000", "1300", "300", "0", "0"), held("u-2", "5000", "5300", "300", "0", "0")],
      lot("u-1", "2025-05-02", "900", "1300"),
      lot("u-2", "2025-05-02", "4000", "4400"),
      lot("u-2", "2026-02-25", null, "900"),
    ),
    series,
  );
  const b = result.beforeTax!;
  // only u-1 counts: 300 against 1,000 x 10 %
  assertNumber("1000", b.capital);
  assertAlmostEquals(difference(b).toNumber(), 200, 0.01);
  assert(coverage(b).lt(1));
  assertEquals([...b.leftOut], [["NO_VALUE", 1]]);
});

Deno.test("BenchmarkComparisonTest.testDividendTakenOut", () => {
  // spec scenario "Dividend taken out": bought for 10,000 at 100, 200 paid out at 110, worth 10,500 at 121
  const bought = "2026-02-10";
  const paid = "2026-04-01";
  const series = prices({ [OPENING]: "98", [bought]: "100", [paid]: "110", [CLOSING]: "121" });
  const result = compare(
    analyseAll([held("u-1", "0", "10500", "500", "200", "0")], lot("u-1", bought, "10000", "10500")),
    series,
    null,
    new Map([["u-1", [{ date: paid, amount: d("200") }]]]),
  );
  const b = result.beforeTax!;
  assertNumber("700", b.beforeTax);
  assertAlmostEquals(b.earned.toNumber(), 2080, 0.01);
  assertAlmostEquals(difference(b).toNumber(), -1380, 0.01);
});

Deno.test("BenchmarkComparisonTest.testDepositKeptInCashChangesNothing", () => {
  // spec scenario "Deposit kept in cash": the portfolio's cash is not part of either side
  const series = prices({ [OPENING]: "100", [CLOSING]: "110" });
  const instruments = [held("u-1", "10000", "10600", "600", "0", "0")];
  const lots = [lot("u-1", "2025-05-02", "9000", "10600")];
  const withoutCash = compare(analyseAll(instruments, ...lots), series).beforeTax!;
  const withCash = compare(analyseWith(performanceOf("0.01", "60000", "0", "60600"), instruments, ...lots), series)
    .beforeTax!;
  assert(difference(withoutCash).eq(difference(withCash)));
  assert(withoutCash.capital.eq(withCash.capital));
});

Deno.test("BenchmarkComparisonTest.testNoInstrumentComparedHasNoPortfolioComparison", () => {
  const series = prices({ "2026-03-02": "100", [CLOSING]: "110" });
  const result = compare(analyseAll([taxed("u-1", "300", "0")], lot("u-1", "2026-02-10", "5000", "5300")), series);
  assertEquals(result.beforeTax, null);
});

Deno.test("BenchmarkComparisonTest.testAfterTaxesOnTheLiquidationBasis", () => {
  // spec "Behind after taxes": 6,900 before taxes on 70,000, taxes of 900 paid on realized gains and dividends of
  // 3,600, unrealized 3,000, benchmark 7,400, 25 %
  const b = beforeTaxOf("6900", "7400", "70000", "70000", "900", "3000", [taxItem("900", "3600", "3000")]);
  const a = afterTax(b, d("0.25"));
  assertNumber("5250", a.portfolio);
  assertNumber("5550", a.benchmark);
  assertNumber("-300", afterTaxDifference(a));
  assertAlmostEquals(afterTaxPortfolioReturn(a).toNumber(), 0.0750, 0.00005);
  assertAlmostEquals(afterTaxBenchmarkReturn(a).toNumber(), 0.0793, 0.00005);
  // spec "Benchmark at a loss": no tax on its side
  const loss = afterTax(
    beforeTaxOf("6900", "-200", "70000", "70000", "900", "3000", [taxItem("900", "3600", "3000")]),
    d("0.25"),
  );
  assertNumber("-200", loss.benchmark);
  // spec "Fund tax paid in advance": 150 paid on deemed income, no sale or dividend, unrealized 1,000 at 27.5 %
  const fund = afterTax(
    beforeTaxOf("1000", "1000", "10000", "10000", "150", "1000", [taxItem("150", "0", "1000")]),
    d("0.275"),
  );
  // a sale today costs 275 less the 150 already paid; the portfolio nets 1,000 - 150 - 125 = 725, the benchmark 725
  assertNumber("725", fund.portfolio);
  assertNumber("725", fund.benchmark);
  // spec "Sale of an old gain": in a shorter period the fund is taxed on its 500 of the period, not on the tax paid
  const shortPeriod = afterTax(
    beforeTaxOf("500", "400", "10000", "10000", "2750", "0", [taxItem("2750", "500", "0")]),
    d("0.275"),
    false,
  );
  assertNumber("362.5", shortPeriod.portfolio);
  assertNumber("290", shortPeriod.benchmark);
});

Deno.test("BenchmarkComparisonTest.testPeriodExcessIsBeforeTaxes", () => {
  // spec "Portfolio ahead": 8.2 % after taxes, taxes of 80 on 10,000 give 9.0 % before taxes; the benchmark 7.5 %
  const result = analyseWith(
    performanceOf("0.082", "10000", "-80", "10820"),
    [item("u-1", "0", "0.09")],
    lot("u-1", "2026-02-10", "5000", "5300"),
  );
  const compared = compare(result, prices({ [OPENING]: "100", [CLOSING]: "107.5" }));
  assertNumber("0.09", compared.portfolioBeforeTax);
  assertNumber("0.082", compared.portfolioReturn);
  assertNumber("0.015", compared.excess);
});

Deno.test("BenchmarkComparisonTest.testMonthlyReturnsDecideThePeriod", () => {
  // linked months take the place of the period's own add-back
  const monthly = new MonthlyReturns(OPENING, CLOSING, [
    { opening: OPENING, closing: CLOSING, ttwror: d("0.1"), openingValue: d("10000"), netDeposits: zero, taxes: zero },
  ]);
  const compared = compare(
    analyseOne("0.09", item("u-1", "0", "0.09"), lot("u-1", "2026-02-10", "5000", "5300")),
    prices({ [OPENING]: "100", [CLOSING]: "107.5" }),
    monthly,
  );
  assertNumber("0.025", compared.excess);
});

Deno.test("BenchmarkComparisonTest.testInstrumentExcessIsBeforeTaxes", () => {
  // spec "Excess before taxes" (change instrument-return-basis): PP's +6.0 % is already before the taxes of 40, so
  // nothing is added back against the benchmark's +9.0 %
  const series = prices({ "2026-02-09": "100", [CLOSING]: "109" });
  const result = compare(analyseAll([taxed("u-1", "340", "40")], lot("u-1", "2026-02-10", "5000", "5300")), series);
  assertNumber("-0.03", result.instruments[0].excessReturn);
  // the money excess still adds the taxes back, because the contribution is after them
  assertNumber("-110", result.instruments[0].moneyExcess);
});

Deno.test("BenchmarkComparisonTest.testTaxStepFromBeforeToAfterTaxes", () => {
  // spec "Benchmark gains from taxes": behind by 500 before taxes, paid 900, a sale adds 750, the benchmark owes
  // 1,850 at 25 %
  const before = beforeTaxOf("6900", "7400", "70000", "70000", "900", "3000", [taxItem("900", "3600", "3000")]);
  const step = taxStep(before, d("0.25"));
  assertNumber("-500", step.before);
  assertNumber("750", step.sale);
  assertNumber("1850", step.benchmark);
  assertNumber("-200", taxStepExtra(step));
  assertNumber("-300", taxStepAfter(step));
  assertNumber(afterTaxDifference(afterTax(before, d("0.25"))).toFixed(), taxStepAfter(step));
});

Deno.test("benchmark comparison: since the first trade keeps the whole period, coverage of nothing is full", () => {
  const series = prices({ [OPENING]: "100", [CLOSING]: "107.5" });
  const whole = compare(analyseOne("0.09", item("u-1", "0", "0.09"), lot("u-1", "2026-02-10", "5000", "5300")), series);
  const window = { ...whole, excess: d("1"), instruments: [], beforeTax: null };
  const joined = since(whole, window);
  assertEquals(joined.excess, whole.excess);
  assertEquals(joined.instruments, []);
  assertNumber("1", coverage(beforeTaxOf("0", "0", "0", "0", "0", "0", [])));
  // an incomplete instrument is not compared; a holding window without an included lot cannot happen
  const result = analyseOne("0.09", item("u-1", "0", "0.09"), lot("u-1", "2026-02-10", "5000", "5300"));
  const i: InstrumentResult = { ...result.instruments[0], incomplete: true };
  assertEquals(instrumentBenchmark(i, series).moneyExcess, null);
  assertThrows(() => instrumentBenchmark({ ...result.instruments[0], lots: [] }, series));
});
