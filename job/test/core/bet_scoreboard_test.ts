// Port of BetScoreboardTest: the rows, the total and the verdict of the bet scoreboard on invented values (spec
// bet-scoreboard).
import { assert, assertAlmostEquals, assertEquals, assertFalse } from "@std/assert";
import { beforeTaxOf, difference } from "../../src/core/benchmark_comparison.ts";
import { BenchmarkPrices } from "../../src/core/benchmark_prices.ts";
import { type Assignment, CORE_KEY, type Split } from "../../src/core/bet_split.ts";
import { betScoreboard, hasBets, hasCore, months, type Scoreboard, verdict } from "../../src/core/bet_scoreboard.ts";
import { plusMonths } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import { type Held, InstrumentReturns } from "../../src/core/instrument_returns.ts";
import { type Month, risk } from "../../src/core/monthly_returns.ts";
import type { Period } from "../../src/core/performance_periods.ts";
import type { Compared, Exclusion, Mirror } from "../../src/core/trade_mirror.ts";
import type { Trade } from "../../src/source/pp_model.ts";
import { assertDec } from "../support/decimal.ts";

const WINDOW: Period = { kind: "SINCE_FIRST_TRADE", opening: "2020-01-01", closing: "2024-01-01", available: true };
const PRICES = new BenchmarkPrices({}, "EUR", "EUR", {});
const d = (value: string) => new Dec(value);
const assertNumber = (expected: string, actual: Dec | null) =>
  assertDec(actual!.toDecimalPlaces(4, Dec.ROUND_HALF_UP), expected, actual!.toFixed());

const lot = (uuid: string, start: string): Trade => ({
  status: "open",
  direction: "long",
  instrumentUuid: uuid,
  instrumentName: "Name " + uuid,
  start: start + "T00:00",
  end: null,
  shares: d("10"),
  entryValue: d("1000"),
  exitValue: null,
  profitLoss: null,
  returnRate: null,
  holdingPeriodDays: 0,
});

/** An instrument that earned `excess` more than its benchmark account: the contribution is the excess. */
function compared(uuid: string, closing: string, excess: string, capital: string, start: string): Compared {
  return {
    instrument: {
      performance: {
        uuid,
        name: "Name " + uuid,
        currencyCode: "EUR",
        valuation: { shares: d("10"), openingValue: d("0"), closingValue: d(closing), periodCostBasis: d("0") },
        gains: null,
        income: null,
        expenses: null,
        moneyWeighted: null,
        timeWeighted: null,
        risk: null,
      },
      kind: "OTHER",
      contribution: d(excess),
      currencyPart: d("0"),
      annualizedReturn: null,
      holdingWindow: null,
      shortHolding: false,
      incomplete: false,
      lots: [],
      trades: [lot(uuid, start)],
    },
    account: { closingValue: d("0"), inflows: d("0"), outflows: d("0"), averageCapital: d(capital) },
  };
}

const mirrorOf = (
  leftOut: Map<Exclusion, number>,
  comparedWeight: string,
  totalWeight: string,
  ...compared: Compared[]
): Mirror => ({ compared, comparedWeight: d(comparedWeight), totalWeight: d(totalWeight), leftOut });
const mirror = (...compared: Compared[]) => mirrorOf(new Map(), "100000", "100000", ...compared);

function split(bets: Record<string, Assignment>, ...coreUuids: string[]): Split {
  const map = new Map(Object.entries(bets));
  for (const uuid of coreUuids) {
    map.set(uuid, { side: "CORE", key: CORE_KEY, label: "", overlap: d("0.85"), uncompared: false });
  }
  return { byUuid: map, benchmarkMissing: false, coreNamed: false };
}

const bet = (uuid: string): Assignment => ({
  side: "BET",
  key: "i:" + uuid,
  label: "Name " + uuid,
  overlap: null,
  uncompared: false,
});

const scoreboard = (m: Mirror, s: Split): Scoreboard => betScoreboard(m, WINDOW, s, null, PRICES)!;

const coreAndTwoBets = () =>
  mirror(
    compared("core", "70000", "1200", "70000", "2020-01-01"),
    compared("loss", "20000", "-2500", "20000", "2020-03-02"),
    compared("gain", "10000", "400", "10000", "2021-05-03"),
  );

Deno.test("BetScoreboardTest.testCoreAndTwoBets", () => {
  // spec "Core and two bets": shares of 70%, 20% and 10%, the larger loss first, the total row at -900
  const result = scoreboard(coreAndTwoBets(), split({ loss: bet("loss"), gain: bet("gain") }, "core"));
  assertEquals(result.rows.map((r) => r.label), ["", "Name loss", "Name gain"]);
  assertEquals(result.rows.map((r) => r.core), [true, false, false]);
  assertNumber("0.7", result.rows[0].share);
  assertNumber("0.2", result.rows[1].share);
  assertNumber("0.1", result.rows[2].share);
  assertNumber("1200", result.rows[0].moneyExcess);
  assertNumber("-2500", result.rows[1].moneyExcess);
  assertNumber("400", result.rows[2].moneyExcess);
  assertNumber("-900", result.total.moneyExcess);
  assertNumber("1", result.total.share);
  assertEquals(result.total.verdict, null);
  assertEquals(result.rows.map((r) => r.firstHeld), ["2020-01-01", "2020-03-02", "2021-05-03"]);
});

Deno.test("BetScoreboardTest.testLeadFigures", () => {
  // spec "Bets behind, core ahead": the bets hold 30% and earned 2,100 less, the core earned 1,200 more
  const result = scoreboard(coreAndTwoBets(), split({ loss: bet("loss"), gain: bet("gain") }, "core"));
  assertNumber("0.3", result.betShare);
  assertNumber("-2100", result.betExcess);
  assertNumber("1200", result.coreExcess);
  assert(hasBets(result));
  assert(hasCore(result));
});

Deno.test("BetScoreboardTest.testNoBets", () => {
  // spec "No bets": the core row and the total row only
  const result = scoreboard(
    mirror(compared("a", "60000", "100", "60000", "2020-01-01"), compared("b", "40000", "50", "40000", "2020-01-01")),
    split({}, "a", "b"),
  );
  assertFalse(hasBets(result));
  assertEquals(result.rows.length, 1);
  assert(result.rows[0].core);
  assertNumber("150", result.total.moneyExcess);
  assertNumber("0", result.betShare);
});

Deno.test("BetScoreboardTest.testSoldBet", () => {
  // spec "Sold bet": a share of 0%, marked sold, -300
  const result = scoreboard(
    mirror(
      compared("core", "80000", "500", "80000", "2020-01-01"),
      compared("gone", "0", "-300", "5000", "2021-01-04"),
    ),
    split({ gone: bet("gone") }, "core"),
  );
  const sold = result.rows[1];
  assert(sold.sold);
  assertNumber("0", sold.share);
  assertNumber("-300", sold.moneyExcess);
  assertFalse(result.rows[0].sold);
});

Deno.test("BetScoreboardTest.testExcessPerYear", () => {
  // spec "Excess per year": an average capital of 10,000 over 4 years and 1,000 less than the benchmark: -2.50 pp
  const result = scoreboard(
    mirror(compared("bet", "11000", "-1000", "10000", "2020-01-01")),
    split({ bet: bet("bet") }),
  );
  assertNumber("-0.025", result.rows[0].perYear);
  assertNumber("-0.025", result.total.perYear);
});

Deno.test("BetScoreboardTest.testRowHeldUnderAYearShowsNoExcessPerYear", () => {
  // spec "Held under a year": held for 6 months to the closing date, 1,000 less than the benchmark: a dash
  const result = scoreboard(
    mirror(
      compared("short", "11000", "-1000", "1250", "2023-07-01"),
      compared("long", "11000", "-1000", "10000", "2020-01-01"),
    ),
    split({ short: bet("short"), long: bet("long") }),
  );
  assertEquals(result.rows.find((r) => r.label.includes("short"))!.perYear, null);
  assertNumber("-0.025", result.rows.find((r) => r.label.includes("long"))!.perYear);
});

Deno.test("BetScoreboardTest.testNoCapitalMeansNoExcessPerYear", () => {
  const result = scoreboard(mirror(compared("bet", "11000", "-1000", "0", "2020-01-01")), split({ bet: bet("bet") }));
  assertEquals(result.rows[0].perYear, null);
});

Deno.test("BetScoreboardTest.testGroupedInstrumentsAreOneRowWithTheSum", () => {
  // spec "Two funds in one bet"
  const group: Assignment = {
    side: "BET",
    key: "g:Emerging markets",
    label: "Emerging markets",
    overlap: null,
    uncompared: false,
  };
  const result = scoreboard(
    mirror(
      compared("core", "50000", "0", "50000", "2020-01-01"),
      compared("e1", "20000", "-700", "20000", "2020-02-03"),
      compared("e2", "30000", "-300", "30000", "2020-04-01"),
    ),
    split({ e1: group, e2: group }, "core"),
  );
  assertEquals(result.rows.length, 2);
  const row = result.rows[1];
  assertEquals(row.label, "Emerging markets");
  assertNumber("-1000", row.moneyExcess);
  assertNumber("0.5", row.share);
  assertEquals(row.members.length, 2);
  assertEquals(row.firstHeld, "2020-02-03");
});

Deno.test("BetScoreboardTest.testTotalEqualsTheLeadCardFigure", () => {
  // spec "Same figure": the total row is the money excess of the comparison, by construction
  const m = coreAndTwoBets();
  const result = scoreboard(m, split({ loss: bet("loss"), gain: bet("gain") }, "core"));
  assert(difference(beforeTaxOf(m)!).eq(result.total.moneyExcess));
});

Deno.test("BetScoreboardTest.testInstrumentLeftOutIsInNoRowAndTheCardKnowsWhy", () => {
  // spec "Instrument left out": it is in no row, the coverage and the reason are carried
  const m = mirrorOf(
    new Map([["INCOMPLETE_TRADES", 1]]),
    "90000",
    "100000",
    compared("core", "90000", "10", "90000", "2020-01-01"),
  );
  const result = scoreboard(m, split({}, "core"));
  assertEquals(result.rows.length, 1);
  assertNumber("0.9", result.coverage);
  assertEquals([...result.leftOut], [["INCOMPLETE_TRADES", 1]]);
});

Deno.test("BetScoreboardTest.testNothingComparedMeansNoCard", () => {
  assertEquals(betScoreboard(mirror(), WINDOW, split({}), null, PRICES), null);
});

/** Months of excess with the given annual mean and tracking error, alternating around the mean. */
function monthsOf(count: number, meanPerYear: number, trackingError: number): Month[] {
  const out: Month[] = [];
  const mean = meanPerYear / 12;
  // two values around the mean, whose sample standard deviation gives the tracking error
  const spread = trackingError / Math.sqrt(12) * Math.sqrt((count - 1.0) / count);
  let day = "2019-01-01";
  for (let i = 0; i < count; i++) {
    const benchmark = 0.004 + (i % 7) * 0.001;
    out.push({
      opening: day,
      closing: plusMonths(day, 1),
      portfolio: benchmark + mean + (i % 2 === 0 ? spread : -spread),
      benchmark,
    });
    day = plusMonths(day, 1);
  }
  return out;
}

Deno.test("BetScoreboardTest.testLargeGapShortHistory", () => {
  // spec "Large gap, short history": 20 months say so, whatever the gap
  const v = verdict(monthsOf(20, -0.30, 0.05));
  assertEquals(v.kind, "TOO_SHORT");
  assertEquals(v.months, 20);
  assertEquals(v.yearsNeeded, null);
});

Deno.test("BetScoreboardTest.testConsistentWithLuck", () => {
  // spec "Consistent with luck": a mean of -2.0% and a tracking error of 10% give -0.20 and about 96 years
  const ms = monthsOf(60, -0.02, 0.10);
  assertAlmostEquals(risk(ms)!.informationRatio!, -0.20, 1e-9);
  const v = verdict(ms);
  assertEquals(v.kind, "LUCK");
  assertEquals(v.months, 60);
  assertAlmostEquals(v.yearsNeeded!, 96.04, 0.01);
});

Deno.test("BetScoreboardTest.testDistinguishable", () => {
  // spec "Distinguishable": +9.0% against a tracking error of 8% over 5 years
  const v = verdict(monthsOf(60, 0.09, 0.08));
  assertEquals(v.kind, "DISTINGUISHABLE");
  assert(v.yearsNeeded! < 5);
});

Deno.test("BetScoreboardTest.testRowsWithoutInstrumentReturnsHaveNoMonths", () => {
  const result = scoreboard(coreAndTwoBets(), split({ loss: bet("loss"), gain: bet("gain") }, "core"));
  for (const row of result.rows) {
    assertEquals(row.verdict!.kind, "TOO_SHORT");
    assertEquals(row.verdict!.months, 0);
  }
});

Deno.test("BetScoreboardTest.testMonthsOfAGroupFromTheIntervals", () => {
  const window: Period = { kind: "SINCE_FIRST_TRADE", opening: "2024-01-15", closing: "2024-04-15", available: true };
  const prices = new BenchmarkPrices(
    { "2024-01-15": d("100"), "2024-02-15": d("101"), "2024-03-15": d("102.01"), "2024-04-15": d("103.0301") },
    "EUR",
    "EUR",
    {},
  );
  const starts = ["2024-01-15", "2024-02-15", "2024-03-15"];
  const held = (opening: string, closing: string, ttwror: string | null): Held => ({
    openingValue: d(opening),
    closingValue: d(closing),
    ttwror: ttwror == null ? null : d(ttwror),
  });
  const intervals = starts.map((start, i) => ({
    opening: start,
    closing: plusMonths(start, 1),
    // "a" is worth 3,000 and returns 2%, "b" 1,000 and 6%; in the last month "b" is sold and "a" has no return
    instruments: new Map([
      ["a", held("3000", "3060", i === 2 ? null : "0.02")],
      ["b", i === 2 ? held("1000", "0", "0.5") : held("1000", "1060", "0.06")],
    ]),
  }));
  const returns = new InstrumentReturns(intervals);
  const ms = months(new Set(["a", "b"]), window, returns, prices);
  // the weighted return of the instruments held throughout: (3000 * 2% + 1000 * 6%) / 4000 = 3%
  assertEquals(ms.length, 2);
  assertAlmostEquals(ms[0].portfolio, 0.03, 1e-12);
  assertAlmostEquals(ms[0].benchmark, 0.01, 1e-9);
  assertEquals(ms[1].closing, "2024-03-15");
  assertEquals(months(new Set(["a"]), window, returns, prices).length, 2);
  assertAlmostEquals(months(new Set(["a"]), window, returns, prices)[0].portfolio, 0.02, 1e-12);
});

Deno.test("bet scoreboard: an instrument the split does not know is a bet of its own; funds not compared are named", () => {
  const unknown = scoreboard(mirror(compared("x", "100", "5", "100", "2020-01-01")), split({}));
  assertEquals(unknown.rows[0].key, "i:x");
  const s = split({ f: { ...bet("f"), uncompared: true } });
  const named = betScoreboard(
    mirrorOf(new Map(), "0", "0", compared("f", "0", "1", "1", "2019-01-01")),
    WINDOW,
    s,
    null,
    PRICES,
  )!;
  assertEquals(named.uncompared, ["Name f"]);
  assertNumber("1", named.coverage);
  assertNumber("0", named.total.share);
  // a lot carried in opens on the window's opening
  assertEquals(named.rows[0].firstHeld, "2020-01-01");
});
