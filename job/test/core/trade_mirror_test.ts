// Port of TradeMirrorTest: the flows and exclusions of the trade-mirror change on invented values.
import { assert, assertEquals } from "@std/assert";
import { benchmarkAccount, earnings, type Flow } from "../../src/core/benchmark_account.ts";
import { BenchmarkPrices } from "../../src/core/benchmark_prices.ts";
import { plusDays, plusMonths } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import type { InstrumentResult, PeriodResult } from "../../src/core/performance_analysis.ts";
import type { Period } from "../../src/core/performance_periods.ts";
import { type Dividend, dividendsOf, flows, mirrorAccount, tradeMirror } from "../../src/core/trade_mirror.ts";
import type { InstrumentPerformance, InstrumentPerformances, Performance, Trade } from "../../src/source/pp_model.ts";
import { assertDec } from "../support/decimal.ts";

const OPENING = "2025-12-31";
const MIDDLE = "2026-03-02";
const CLOSING = "2026-05-20";
const YTD: Period = { kind: "YEAR_TO_DATE", opening: OPENING, closing: CLOSING, available: true };
const d = (value: string) => new Dec(value);
const assertNumber = (expected: string, actual: Dec) =>
  assertDec(actual.toDecimalPlaces(2, Dec.ROUND_HALF_UP), expected, actual.toFixed());
const prices = (p: Record<string, string>) =>
  new BenchmarkPrices(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, d(v)])), "EUR", "EUR", {});

function lotOf(direction: string, start: string, end: string | null, entry: string | null, exit: string | null): Trade {
  return {
    status: end == null ? "open" : "closed",
    direction,
    instrumentUuid: "u-1",
    instrumentName: "Name u-1",
    start: start + "T00:00",
    end: end == null ? null : end + "T00:00",
    shares: d("10"),
    entryValue: entry == null ? null : d(entry),
    exitValue: exit == null ? null : d(exit),
    profitLoss: null,
    returnRate: null,
    holdingPeriodDays: 0,
  };
}

const lot = (start: string, end: string | null, entry: string | null, exit: string | null) =>
  lotOf("long", start, end, entry, exit);

function performance(uuid: string, extra: Partial<InstrumentPerformance> = {}): InstrumentPerformance {
  return {
    uuid,
    name: "Name " + uuid,
    currencyCode: "EUR",
    valuation: null,
    gains: null,
    income: null,
    expenses: null,
    moneyWeighted: null,
    timeWeighted: null,
    risk: null,
    ...extra,
  };
}

function instrument(
  uuid: string,
  opening: string | null,
  closing: string | null,
  incomplete: boolean,
  ...trades: Trade[]
): InstrumentResult {
  const valuation = opening == null
    ? null
    : { shares: d("10"), openingValue: d(opening), closingValue: d(closing!), periodCostBasis: d("0") };
  return {
    performance: performance(uuid, { valuation }),
    kind: "OTHER",
    contribution: d("0"),
    currencyPart: d("0"),
    annualizedReturn: null,
    holdingWindow: null,
    shortHolding: false,
    incomplete,
    lots: [],
    trades,
  };
}

const periodOf = (period: Period, ...instruments: InstrumentResult[]): PeriodResult => ({
  period,
  performance: null as unknown as Performance,
  instruments,
  performanceChange: d("0"),
  cashAndOther: d("0"),
  kinds: [],
});

const sum = (fs: readonly Flow[], day: string) =>
  fs.filter((f) => f.date === day).reduce((s, f) => s.plus(f.amount), new Dec(0));

Deno.test("TradeMirrorTest.testOpeningValueAndPartialSale", () => {
  // two lots carried in worth 10,000 together; one of them is sold for 3,000 in March
  const f = flows(
    YTD,
    instrument(
      "u-1",
      "10000",
      "7700",
      false,
      lot("2024-05-02", "2026-03-02", "2500", "3000"),
      lot("2024-05-02", null, "6000", null),
    ),
    [],
  );
  assertEquals(f.exclusion, null);
  assertNumber("10000", sum(f.flows, OPENING));
  assertNumber("-3000", sum(f.flows, MIDDLE));
  assertEquals(f.flows.length, 2);
});

Deno.test("TradeMirrorTest.testBuyInsideThePeriod", () => {
  const f = flows(YTD, instrument("u-1", "0", "5300", false, lot("2026-02-10", null, "5000", null)), []);
  assertEquals(f.flows.length, 1);
  assertEquals(f.flows[0].date, "2026-02-10");
  assertDec(f.flows[0].amount, "5000");
});

Deno.test("TradeMirrorTest.testTransferChangesNothing", () => {
  // a transfer ends a lot and starts a new one at the same value on the same day
  const p = prices({ [OPENING]: "100", [MIDDLE]: "110", [CLOSING]: "121" });
  const moved = flows(
    YTD,
    instrument(
      "u-1",
      "10000",
      "12000",
      false,
      lot("2024-05-02", "2026-03-02", "8000", "11000"),
      lot("2026-03-02", null, "11000", null),
    ),
    [],
  );
  const kept = flows(YTD, instrument("u-1", "10000", "12000", false, lot("2024-05-02", null, "8000", null)), []);
  const a = benchmarkAccount(OPENING, CLOSING, moved.flows, p)!;
  const b = benchmarkAccount(OPENING, CLOSING, kept.flows, p)!;
  assertNumber(earnings(b).toFixed(), earnings(a));
  assertNumber(b.averageCapital.toFixed(), a.averageCapital);
});

Deno.test("TradeMirrorTest.testLotBoughtBeforeTheBenchmarkHistory", () => {
  // spec "Lot bought before the benchmark history": the fund enters with its value at the comparison start
  const start = "2020-01-02";
  const end = "2020-12-30";
  const period: Period = { kind: "SINCE_FIRST_TRADE", opening: start, closing: end, available: true };
  const p = prices({ [start]: "100", [end]: "110" });
  const fund = instrument("u-1", "8000", "8800", false, lot("2018-04-03", null, "5000", null));
  const mirror = tradeMirror(periodOf(period, fund), new Map(), p);
  assertEquals(mirror.compared.length, 1);
  assertNumber("800", earnings(mirrorAccount(mirror)));
  assertNumber("1", mirror.comparedWeight.div(mirror.totalWeight));
});

Deno.test("TradeMirrorTest.testDividendsLeaveOnTheirDates", () => {
  const f = flows(YTD, instrument("u-1", "10000", "10500", false, lot("2024-05-02", null, "8000", null)), [
    { date: MIDDLE, amount: d("200") },
    { date: OPENING, amount: d("50") },
    { date: plusDays(CLOSING, 1), amount: d("70") },
  ]);
  assertNumber("-200", sum(f.flows, MIDDLE));
  assertNumber("10000", sum(f.flows, OPENING));
  assertEquals(f.flows.length, 2);
});

function income(uuid: string, dividends: string, count: number, last: string | null): InstrumentPerformance {
  return performance(uuid, { income: { dividends: d(dividends), dividendCount: count, lastDividend: last } });
}

const month = (items: InstrumentPerformance[]): InstrumentPerformances => ({
  openingDate: plusMonths(MIDDLE, -1),
  closingDate: MIDDLE,
  reportingCurrency: "EUR",
  items,
});

const plain = (m: Map<string, Dividend>) =>
  Object.fromEntries([...m].map(([k, v]) => [k, [v.date, v.amount.toFixed()]]));

Deno.test("TradeMirrorTest.testOneDividendInAMonthLeavesOnItsDate", () => {
  const dated = dividendsOf(
    month([income("u-1", "120", 1, "2026-03-12"), income("u-2", "0", 0, null), performance("u-3")]),
    MIDDLE,
  );
  assertEquals(plain(dated), { "u-1": ["2026-03-12", "120"] });
});

Deno.test("TradeMirrorTest.testSeveralDividendsInAMonthLeaveOnItsClosing", () => {
  const dated = dividendsOf(month([income("u-1", "90", 3, "2026-02-27"), income("u-2", "40", 1, null)]), MIDDLE);
  assertEquals(plain(dated), { "u-1": [MIDDLE, "90"], "u-2": [MIDDLE, "40"] });
});

Deno.test("TradeMirrorTest.testReasonsToLeaveOut", () => {
  const reason = (i: InstrumentResult) => flows(YTD, i, []).exclusion;
  assertEquals(reason(instrument("u-1", "0", "100", false, lotOf("short", "2026-02-10", null, "100", null))), "SHORT");
  assertEquals(
    reason(instrument("u-1", "0", "100", false, lotOf("sideways", "2026-02-10", null, "100", null))),
    "UNKNOWN_DIRECTION",
  );
  assertEquals(reason(instrument("u-1", "0", "100", false, lot("2026-02-10", null, null, null))), "NO_VALUE");
  assertEquals(reason(instrument("u-1", "100", "0", false, lot("2024-02-10", "2026-02-10", "90", null))), "NO_VALUE");
  assertEquals(reason(instrument("u-1", null, null, false, lot("2024-02-10", null, "90", null))), "NO_OPENING_VALUE");
  // a lot that ended before the period is not part of it, nor one that starts after it
  assertEquals(
    reason(instrument("u-1", "0", "0", false, lotOf("short", "2024-02-10", "2025-06-10", "90", "80"))),
    null,
  );
  assertEquals(reason(instrument("u-1", "0", "0", false, lotOf("short", "2026-06-10", null, "90", null))), null);
});

Deno.test("TradeMirrorTest.testInstrumentWithATradeWarning", () => {
  // spec "Instrument with a trade warning": 5,000 left out of 50,000
  const p = prices({ [OPENING]: "100", [CLOSING]: "110" });
  const mirror = tradeMirror(
    periodOf(
      YTD,
      instrument("u-1", "0", "5000", true),
      instrument("u-2", "40000", "45000", false, lot("2024-05-02", null, "30000", null)),
    ),
    new Map(),
    p,
  );
  assertEquals(mirror.compared.length, 1);
  assertNumber("0.90", mirror.comparedWeight.div(mirror.totalWeight));
  assertEquals([...mirror.leftOut], [["INCOMPLETE_TRADES", 1]]);
});

Deno.test("TradeMirrorTest.testSoldInstrumentWithAWarning", () => {
  // spec "Sold instrument with a warning": no weight, still counted
  const p = prices({ [OPENING]: "100", [CLOSING]: "110" });
  const mirror = tradeMirror(
    periodOf(
      YTD,
      instrument("u-1", "0", "0", true),
      instrument("u-2", "40000", "45000", false, lot("2024-05-02", null, "30000", null)),
    ),
    new Map(),
    p,
  );
  assertNumber("1", mirror.comparedWeight.div(mirror.totalWeight));
  assertEquals([...mirror.leftOut], [["INCOMPLETE_TRADES", 1]]);
});

Deno.test("TradeMirrorTest.testFlowWithoutPrice", () => {
  const p = prices({ [MIDDLE]: "100", [CLOSING]: "110" });
  const mirror = tradeMirror(
    periodOf(YTD, instrument("u-1", "0", "5000", false, lot("2026-02-10", null, "4000", null))),
    new Map(),
    p,
  );
  assert(mirror.compared.length === 0);
  assertEquals([...mirror.leftOut], [["NO_PRICE", 1]]);
});

Deno.test("trade mirror: dividends by uuid and reasons in enum order", () => {
  const p = prices({ [OPENING]: "100", [MIDDLE]: "100", [CLOSING]: "110" });
  const mirror = tradeMirror(
    periodOf(
      YTD,
      instrument("u-9", "0", "100", false, lot("2026-04-01", null, "100", null)),
      instrument("u-1", "0", "5000", true),
      instrument("u-2", "10000", "11000", false, lot("2024-05-02", null, "8000", null)),
    ),
    new Map([["u-2", [{ date: MIDDLE, amount: d("100") }]]]),
    p,
  );
  assertEquals([...mirror.leftOut], [["INCOMPLETE_TRADES", 1], ["NO_PRICE", 1]]);
  assertDec(mirrorAccount(mirror).outflows, "100");
});
