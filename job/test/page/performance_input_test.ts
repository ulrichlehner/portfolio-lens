// PerformanceInput has no Java test class of its own; the helpers of the record are covered here.
import { assertEquals } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import {
  benchmarkLabel,
  comparedUpTo,
  goldLabel,
  goldOf,
  growthOf,
  instrumentCount,
  STATES,
  stretchesOf,
  without,
} from "../../src/page/performance_input.ts";
import { comparison, okInput, periodOf } from "../support/performance_fixture.ts";

Deno.test("PerformanceInput.without: a result without periods", () => {
  const input = without("FAILED", "synthetic reason", "EUR", "NOT_CONFIGURED", null, null, null);

  assertEquals(STATES, ["OK", "NO_TRADES", "FAILED"]);
  assertEquals(input.state, "FAILED");
  assertEquals(input.failure, "synthetic reason");
  assertEquals(input.periods, []);
  assertEquals(input.results, []);
  assertEquals(input.tradeWarnings, 0);
  assertEquals(instrumentCount(input), 0);
  assertEquals(benchmarkLabel(input), null);
});

Deno.test("PerformanceInput.benchmarkLabel: name and identifier, or the identifier alone", () => {
  assertEquals(benchmarkLabel(okInput()), "IE00SYNTH0001");
  assertEquals(benchmarkLabel(okInput({ benchmarkName: "Synthetic World" })), "Synthetic World · IE00SYNTH0001");
});

Deno.test("PerformanceInput.goldOf: the comparison of a period and the label", () => {
  const gold = {
    id: "XAU",
    name: null,
    state: "OK" as const,
    lastPriceDate: null,
    comparisons: [comparison(periodOf("ONE_YEAR"))],
  };

  assertEquals(goldOf(gold, "ONE_YEAR")?.period.kind, "ONE_YEAR");
  assertEquals(goldOf(gold, "TEN_YEARS"), null);
  assertEquals(goldLabel(gold), "XAU");
  assertEquals(goldLabel({ ...gold, name: "Synthetic gold" }), "Synthetic gold");
});

Deno.test("PerformanceInput.stretchesOf and growthOf: absent periods give nothing", () => {
  const stretch = {
    kind: "OWN" as never,
    opening: "2020-01-01",
    closing: "2021-01-01",
    difference: new Dec(1),
    partial: false,
  };
  const point = { date: "2021-01-01", value: new Dec(101) } as never;
  const input = okInput({
    stretches: [{ kind: "ONE_YEAR", stretches: [stretch] }],
    growth: [{ kind: "ONE_YEAR", points: [point] }],
  });

  assertEquals(stretchesOf(input, "ONE_YEAR"), [stretch]);
  assertEquals(stretchesOf(input, "TEN_YEARS"), null);
  assertEquals(growthOf(input, "ONE_YEAR"), [point]);
  assertEquals(growthOf(input, "TEN_YEARS"), []);
});

Deno.test("PerformanceInput.comparedUpTo: the closing day of the periods, only with a valuation date", () => {
  assertEquals(comparedUpTo(okInput()), null);
  assertEquals(comparedUpTo(okInput({ valuationDate: "2026-01-20" })), "2026-01-15");
  assertEquals(comparedUpTo(okInput({ valuationDate: "2026-01-20", periods: [] })), null);
});

Deno.test("PerformanceInput.instrumentCount: the most instruments of any period", () => {
  const input = okInput();
  const instrument = {} as never;
  const results = [{ ...input.results[0], instruments: [instrument, instrument] }, input.results[1]];
  assertEquals(instrumentCount({ ...input, results }), 2);
});
