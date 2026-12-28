// PageFacts has no Java test class of its own; its Java coverage came from the page data tests. These tests cover the
// figures of `periods` on a synthetic performance input.
import { assert, assertEquals } from "@std/assert";
import type { InstrumentBenchmark, PeriodBenchmark } from "../../src/core/benchmark_comparison.ts";
import { Dec } from "../../src/core/decimal.ts";
import type { PeriodResult } from "../../src/core/performance_analysis.ts";
import { periods } from "../../src/page/page_facts.ts";
import type { PageInput } from "../../src/page/page_input.ts";
import { without } from "../../src/page/performance_input.ts";
import { assertDec } from "../support/decimal.ts";
import { comparison, okInput, periodOf, resultOf } from "../support/performance_fixture.ts";

const pageOf = (performance: ReturnType<typeof okInput>): PageInput => ({ performance }) as unknown as PageInput;

Deno.test("PageFacts.periods: no periods unless the performance is OK", () => {
  assertEquals(periods(pageOf(without("NO_TRADES", null, "EUR", "OK", null, null, null))), []);
  assertEquals(periods(pageOf(without("FAILED", "synthetic", "EUR", "NOT_CONFIGURED", null, null, null))), []);
});

Deno.test("PageFacts.periods: the money comparison without a tax rate", () => {
  const result = periods(pageOf(okInput()));

  assertEquals(result.map((p) => p.kind), ["SINCE_FIRST_TRADE", "ONE_YEAR"]);
  assertEquals(result.map((p) => p.label), ["Since first trade", "1 year"]);
  const since = result[0];
  assert(since.beforeTax != null);
  assertDec(since.beforeTax.difference, "-500");
  assertDec(since.beforeTax.portfolioReturn, "0.08");
  assertDec(since.beforeTax.benchmarkReturn, "0.09");
  assertDec(since.beforeTax.points, "-0.01");
  assertDec(since.beforeTax.coverage, "1");
  assertEquals(since.beforeTax.afterTax, null);
  assertEquals(since.gold, null);
  assertEquals(since.kinds, []);
  assertEquals(result[1].beforeTax, null);
  assertEquals(result[1].gold, null);
});

Deno.test("PageFacts.periods: after taxes on the whole history and in a shorter period", () => {
  const taxRate = { rate: new Dec("0.25"), set: true, name: null };
  const whole = periods(pageOf(okInput({ taxRate })))[0].beforeTax!.afterTax!;
  assert(whole.wholeHistory);
  // 4000 - 100 paid; the sale tax of 25% of 100 unrealized is covered by the prepaid tax: 3900; the benchmark 4500 less 25%
  assertDec(whole.portfolio, "3900");
  assertDec(whole.benchmark, "3375");
  assertDec(whole.difference, "525");
  assertDec(whole.capital, "50000");
  assertDec(whole.points, whole.portfolioReturn.minus(whole.benchmarkReturn).toString());

  // from a later comparison start the period is not the whole history; 25% of the positive earnings of the period
  const shorter = periods(pageOf(okInput({ taxRate, comparisonStart: "2021-01-01" })))[0].beforeTax!.afterTax!;
  assert(!shorter.wholeHistory);
  assertDec(shorter.portfolio, "3925");
});

Deno.test("PageFacts.periods: gold is compared on the same basis", () => {
  const since = periodOf("SINCE_FIRST_TRADE");
  const gold = {
    id: "XAU",
    name: null,
    state: "OK" as const,
    lastPriceDate: "2026-01-15",
    comparisons: [comparison(since)],
  };

  const result = periods(pageOf(okInput({ gold, taxRate: { rate: new Dec("0.25"), set: false, name: null } })));

  assert(result[0].gold != null);
  assertDec(result[0].gold.difference, "-500");
  assert(result[0].gold.afterTax != null);
  assertEquals(result[1].gold, null);
});

Deno.test("PageFacts.periods: the drivers compare with the benchmark when its prices start after the first trade", () => {
  // the benchmark has no return for the whole period; the money comparison and the instruments start later
  const since = periodOf("SINCE_FIRST_TRADE");
  const whole = { ...comparison(since), benchmarkReturn: null, excess: null };
  const held = [["a", "39000", "-400"], ["b", "9000", "250"], ["c", "-20", null]] as const;
  const result = {
    ...resultOf(since),
    instruments: held.map(([uuid, contribution]) => ({
      performance: { uuid, name: uuid },
      contribution: new Dec(contribution),
      shortHolding: false,
    })),
  } as unknown as PeriodResult;
  const instruments = held.map(([uuid, , excess]) => ({
    uuid,
    moneyExcess: excess == null ? null : new Dec(excess),
  })) as unknown as InstrumentBenchmark[];
  const driversOf = (benchmark: PeriodBenchmark) =>
    periods(pageOf(okInput({ results: [result], benchmarks: [benchmark], comparisonStart: "2021-01-01" })))[0]
      .compare.drivers;

  const compared = driversOf({ ...whole, instruments });
  assert(compared.againstBenchmark);
  assertEquals(compared.drags.map((d) => [d.name, d.amount.toString()]), [["a", "-400"]]);
  assertEquals(compared.lifts.map((d) => [d.name, d.amount.toString()]), [["b", "250"]]);

  // without any comparison the contributions stay
  const without = driversOf({ ...whole, instruments: [], beforeTax: null });
  assert(!without.againstBenchmark);
  assertEquals(without.lifts.map((d) => d.name), ["a", "b"]);
});
