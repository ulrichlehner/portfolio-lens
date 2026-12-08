// Port of MonthlyReturnsTest: returns before taxes and the risk figures, on invented figures.
import { assert, assertAlmostEquals, assertEquals, assertFalse } from "@std/assert";
import { BenchmarkPrices } from "../../src/core/benchmark_prices.ts";
import { plusMonths } from "../../src/core/dates.ts";
import { toPlainString } from "../../src/core/big_scale.ts";
import { Dec, decOfText } from "../../src/core/decimal.ts";
import {
  alphaDistinguishable,
  appraisalRatio,
  boundaries,
  distinguishable,
  type Interval,
  intervalBeforeTax,
  type Month,
  MonthlyReturns,
  risk,
} from "../../src/core/monthly_returns.ts";

const d = (value: string) => new Dec(value);

function interval(from: string, to: string, ttwror: string, opening: string, taxes: string): Interval {
  return {
    opening: from,
    closing: to,
    ttwror: d(ttwror),
    openingValue: d(opening),
    netDeposits: d("0"),
    taxes: d(taxes),
  };
}

Deno.test("MonthlyReturnsTest.testTaxesAddedBack", () => {
  // spec "Taxes added back": +1.0 %, taxes of 50 (PP signs them negative) on an opening value of 10,000
  assert(intervalBeforeTax(interval("2026-01-20", "2026-02-20", "0.01", "10000", "-50"))!.eq("0.015"));
});

Deno.test("MonthlyReturnsTest.testDepositsCountHalf", () => {
  const i: Interval = {
    opening: "2026-01-20",
    closing: "2026-02-20",
    ttwror: d("0.01"),
    openingValue: d("8000"),
    netDeposits: d("4000"),
    taxes: d("-50"),
  };
  assert(intervalBeforeTax(i)!.eq("0.015"));
});

Deno.test("MonthlyReturnsTest.testNoCapitalNoReturn", () => {
  assertEquals(intervalBeforeTax(interval("2026-01-20", "2026-02-20", "0.01", "0", "-50")), null);
  // without taxes PP's return stands as it is
  assert(intervalBeforeTax(interval("2026-01-20", "2026-02-20", "0.01", "0", "0"))!.eq("0.01"));
});

Deno.test("MonthlyReturnsTest.testLinkedPeriod", () => {
  // spec "Linked period": +1.5 % and -0.5 % before taxes give +0.99 %
  const m = new MonthlyReturns("2026-01-20", "2026-03-20", [
    interval("2026-01-20", "2026-02-20", "0.01", "10000", "-50"),
    interval("2026-02-20", "2026-03-20", "-0.005", "10000", "0"),
  ]);
  assertEquals(m.beforeTax("2026-01-20", "2026-03-20")!.toFixed(4, Dec.ROUND_HALF_UP), "0.0099");
  // a period that needs a missing interval has no return
  assertEquals(m.beforeTax("2026-01-10", "2026-03-20"), null);
});

Deno.test("monthly returns: a linked period has the digits of Java's DECIMAL64 product, not the sum of the scales", () => {
  // PP's returns come with many digits; Java's growth.multiply(1 + r, DECIMAL64) keeps 16 of them, and the page writes
  // the excess with toPlainString: BigDecimal gives 0.002347203059110 for these two months (found on a real portfolio,
  // where the port wrote the same value with the scale of the exact product)
  const month = (from: string, to: string, ttwror: string): Interval => ({
    ...interval(from, to, "0", "10000", "0"),
    ttwror: decOfText(ttwror),
  });
  const m = new MonthlyReturns("2026-01-20", "2026-03-20", [
    month("2026-01-20", "2026-02-20", "0.0123456789012345678"),
    month("2026-02-20", "2026-03-20", "-0.00987654321098765432"),
  ]);
  assertEquals(toPlainString(m.beforeTax("2026-01-20", "2026-03-20")!), "0.002347203059110");
});

Deno.test("MonthlyReturnsTest.testBoundariesCoverMonthsYearEndsAndOpenings", () => {
  const first = "2024-11-05";
  const valuation = "2026-05-20";
  const b = boundaries(first, valuation, ["2025-12-31", "2025-05-20", first, "2024-05-20"]);
  assertEquals(b[0], first);
  assertEquals(b[1], "2024-11-20");
  assert(b.includes("2024-12-31"));
  assert(b.includes("2025-12-31"));
  assert(b.includes("2025-05-20"));
  // an opening before the first trade is not a boundary
  assertFalse(b.includes("2024-05-20"));
  assertEquals(b.at(-1), valuation);
  // 19 month ends after the first trade, two year ends, the first trade: 22 dates, 21 requests
  assertEquals(b.length, 22);
});

Deno.test("MonthlyReturnsTest.testMonthEndClampsToTheLastDay", () => {
  const b = boundaries("2026-01-15", "2026-03-31", []);
  assert(b.includes("2026-02-28"));
  assert(b.includes("2026-01-31"));
});

function months(n: number, portfolio: (i: number) => number, benchmark: (i: number) => number): Month[] {
  const out: Month[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      opening: plusMonths("2020-01-20", i),
      closing: plusMonths("2020-01-20", i + 1),
      portfolio: portfolio(i),
      benchmark: benchmark(i),
    });
  }
  return out;
}

Deno.test("MonthlyReturnsTest.testSmallSteadyExcessIsConsistentWithLuck", () => {
  // spec "Small steady excess": 60 months, annualized mean excess +0.4 %, tracking error 3 %
  const mean = 0.004 / 12;
  const swing = 0.03 / Math.sqrt(12) * Math.sqrt(59.0 / 60.0);
  const r = risk(
    months(60, (i) => 0.01 + (i % 3) * 0.005 + mean + (i % 2 === 0 ? swing : -swing), (i) => 0.01 + (i % 3) * 0.005),
  )!;
  assertAlmostEquals(r.meanExcess, 0.004, 1e-9);
  assertAlmostEquals(r.trackingError, 0.03, 1e-9);
  assertAlmostEquals(r.informationRatio!, 0.13, 0.005);
  assertEquals(Math.round(r.yearsNeeded!), 216);
  assertFalse(distinguishable(r));
});

Deno.test("MonthlyReturnsTest.testExcessFromMoreMarketRisk", () => {
  // spec "Excess from more market risk": every month 1.2 times the benchmark, which rose
  const r = risk(months(48, (i) => 1.2 * (0.01 + (i % 4) * 0.01 - 0.012), (i) => 0.01 + (i % 4) * 0.01 - 0.012))!;
  assertAlmostEquals(r.beta, 1.2, 1e-9);
  assertAlmostEquals(r.alpha, 0.0, 1e-9);
  assert(r.meanExcess > 0);
  // the whole excess is the market exposure
  assertAlmostEquals(r.exposure, r.meanExcess, 1e-9);
});

Deno.test("MonthlyReturnsTest.testAlphaConsistentWithLuck", () => {
  // spec "Alpha consistent with luck": 60 months, alpha +0.6 % a year, residual risk 2 %
  const alpha = 0.006 / 12;
  const swing = 0.02 / Math.sqrt(12) * Math.sqrt(58.0 / 60.0);
  const r = risk(
    months(60, (i) => 0.01 + (i % 3) * 0.005 + alpha + (i % 2 === 0 ? swing : -swing), (i) => 0.01 + (i % 3) * 0.005),
  )!;
  assertAlmostEquals(r.beta, 1.0, 1e-9);
  assertAlmostEquals(r.alpha, 0.006, 1e-9);
  assertAlmostEquals(r.residualRisk, 0.02, 1e-9);
  assertAlmostEquals(appraisalRatio(r)!, 0.3, 1e-9);
  assertEquals(Math.round(r.alphaYearsNeeded!), 43);
  assertFalse(alphaDistinguishable(r));
});

Deno.test("MonthlyReturnsTest.testExcessFromExposureOnly", () => {
  // spec "Excess from exposure only": 20 % cash at zero return, 80 % benchmark
  const r = risk(months(60, (i) => 0.8 * (0.01 + (i % 4) * 0.01 - 0.012), (i) => 0.01 + (i % 4) * 0.01 - 0.012))!;
  assertAlmostEquals(r.beta, 0.8, 1e-9);
  assertAlmostEquals(r.alpha, 0.0, 1e-9);
  assertEquals(r.residualRisk, 0.0);
  assertEquals(appraisalRatio(r), null);
  assertEquals(r.alphaYearsNeeded, null);
  assertFalse(alphaDistinguishable(r));
});

Deno.test("MonthlyReturnsTest.testAlphaZeroNeedsInfiniteYears", () => {
  const swing = 0.01;
  const r = risk(
    months(60, (i) => 0.01 + (i % 3) * 0.005 + (i % 2 === 0 ? swing : -swing), (i) => 0.01 + (i % 3) * 0.005),
  )!;
  assertAlmostEquals(r.alpha, 0.0, 1e-12);
  assert(r.residualRisk > 0);
  assert(r.alphaYearsNeeded! > 999);
});

Deno.test("MonthlyReturnsTest.testAlphaDistinguishable", () => {
  // alpha +6 % a year with residual risk 2 %: appraisal ratio 3, about 0.4 years needed
  const alpha = 0.06 / 12;
  const swing = 0.02 / Math.sqrt(12) * Math.sqrt(58.0 / 60.0);
  const r = risk(
    months(60, (i) => 0.01 + (i % 3) * 0.005 + alpha + (i % 2 === 0 ? swing : -swing), (i) => 0.01 + (i % 3) * 0.005),
  )!;
  assert(alphaDistinguishable(r));
});

Deno.test("MonthlyReturnsTest.testShortHistory", () => {
  // spec "Short history": fewer than 36 months give no figures
  assertEquals(risk(months(35, () => 0.01, () => 0.005)), null);
});

function prices(...dayAndPrice: string[]): BenchmarkPrices {
  const map = new Map<string, Dec>();
  for (let i = 0; i < dayAndPrice.length; i += 2) map.set(dayAndPrice[i], d(dayAndPrice[i + 1]));
  return new BenchmarkPrices(map, "EUR", "EUR", new Map());
}

Deno.test("MonthlyReturnsTest.testGrowthOf100", () => {
  // change lead-chart-and-gold, D1: +1.5 % and -0.5 % before taxes; benchmark and gold as price returns
  const m = new MonthlyReturns("2026-01-20", "2026-03-20", [
    interval("2026-01-20", "2026-02-20", "0.01", "10000", "-50"),
    interval("2026-02-20", "2026-03-20", "-0.005", "10000", "0"),
  ]);
  const bench = prices("2026-01-20", "50", "2026-02-20", "51", "2026-03-20", "52");
  const gold = prices("2026-01-20", "80", "2026-02-20", "72", "2026-03-20", "88");
  const points = m.growth("2026-01-20", "2026-03-20", bench, gold);
  assertEquals(points.length, 3);
  assertAlmostEquals(points[0].portfolio, 100, 1e-9);
  assertAlmostEquals(points[1].portfolio, 101.5, 1e-9);
  assertAlmostEquals(points[2].portfolio, 100.9925, 1e-9);
  assertAlmostEquals(points[2].benchmark, 104, 1e-9);
  assertAlmostEquals(points[1].gold!, 90, 1e-9);
  assertAlmostEquals(points[2].gold!, 110, 1e-9);
  // a missing gold price drops gold from every point, the rest stays
  const without = m.growth("2026-01-20", "2026-03-20", bench, prices("2026-01-20", "80", "2026-03-20", "88"));
  assertEquals(without.length, 3);
  assert(without.every((p) => p.gold == null));
  // a period that opens before the first benchmark price starts at the first boundary with one
  const late = new MonthlyReturns("2026-01-20", "2026-04-20", [
    interval("2026-01-20", "2026-02-20", "0.01", "10000", "0"),
    interval("2026-02-20", "2026-03-20", "0.02", "10000", "0"),
    interval("2026-03-20", "2026-04-20", "0.01", "10000", "0"),
  ]);
  const clipped = late.growth(
    "2026-01-20",
    "2026-04-20",
    prices("2026-02-20", "50", "2026-03-20", "51", "2026-04-20", "52"),
    null,
  );
  assertEquals(clipped[0].date, "2026-02-20");
  assertAlmostEquals(clipped[1].portfolio, 102, 1e-9);
  // one interval is too short for a line
  assertEquals(m.growth("2026-02-20", "2026-03-20", bench, null), []);
});

Deno.test("monthly returns: months on the grid back from the valuation, calendar years, and gaps", () => {
  const first = "2024-11-20";
  const valuation = "2026-01-20";
  const opens: string[] = [];
  for (let k = 0; plusMonths(first, k) < valuation; k++) opens.push(plusMonths(first, k));
  const intervals: Interval[] = [];
  for (const o of opens) {
    const close = plusMonths(o, 1);
    // the year end splits the December interval
    if (o === "2024-12-20" || o === "2025-12-20") {
      const end = o.substring(0, 4) + "-12-31";
      intervals.push(interval(o, end, "0", "1000", "0"), interval(end, close, "0.01", "1000", "0"));
    } else intervals.push(interval(o, close, "0.01", "1000", "0"));
  }
  const m = new MonthlyReturns(first, valuation, intervals);
  const priceMap: Record<string, Dec> = {};
  for (let k = 0; k <= 14; k++) priceMap[plusMonths(first, k)] = d(String(100 + k));
  priceMap["2024-12-31"] = d("101");
  priceMap["2025-12-31"] = d("114");
  const bench = new BenchmarkPrices(priceMap, "EUR", "EUR", {});
  const ms = m.months(bench);
  assertEquals(ms.length, 14);
  assertEquals(ms[0].opening, first);
  assertAlmostEquals(ms[0].portfolio, 0.01, 1e-12);
  assertAlmostEquals(ms[0].benchmark, 0.01, 1e-12);
  const ys = m.years(bench);
  assertEquals(ys.map((y) => y.year), [2025]);
  assertAlmostEquals(ys[0].benchmark.toNumber(), 114 / 101 - 1, 1e-12);
  // a period of nothing, a missing return, and an interval that runs past the end
  assertEquals(m.beforeTax(first, first), null);
  const gap = new MonthlyReturns(first, valuation, [{ ...intervals[0], ttwror: null }]);
  assertEquals(gap.beforeTax(first, plusMonths(first, 1)), null);
  assertEquals(gap.months(bench), []);
  assertEquals(m.beforeTax(first, "2024-12-01"), null);
});

Deno.test("monthly returns: growth needs every interval, a return and a benchmark price", () => {
  const m = new MonthlyReturns("2026-01-20", "2026-03-20", [
    interval("2026-01-20", "2026-02-20", "0.01", "10000", "0"),
    interval("2026-02-20", "2026-03-20", "0.01", "10000", "0"),
  ]);
  const bench = new BenchmarkPrices({ "2026-01-20": d("100"), "2026-03-20": d("110") }, "EUR", "EUR", {});
  // no benchmark price on the middle boundary
  assertEquals(m.growth("2026-01-20", "2026-03-20", bench, null), []);
  const lateBench = new BenchmarkPrices({ "2026-03-01": d("100") }, "EUR", "EUR", {});
  // the benchmark starts after the first interval and no interval opens on its closing
  assertEquals(
    new MonthlyReturns("2026-01-20", "2026-03-20", [interval("2026-01-20", "2026-02-20", "0.01", "10000", "0")]).growth(
      "2026-01-20",
      "2026-03-20",
      lateBench,
      null,
    ),
    [],
  );
  const noReturn = new MonthlyReturns("2026-01-20", "2026-03-20", [
    { ...interval("2026-01-20", "2026-02-20", "0", "10000", "0"), ttwror: null },
    interval("2026-02-20", "2026-03-20", "0.01", "10000", "0"),
  ]);
  const full = new BenchmarkPrices(
    { "2026-01-20": d("100"), "2026-02-20": d("105"), "2026-03-20": d("110") },
    "EUR",
    "EUR",
    {},
  );
  assertEquals(noReturn.growth("2026-01-20", "2026-03-20", full, null), []);
  assertEquals(m.growth("2026-01-20", "2026-03-10", full, null), []);
});
