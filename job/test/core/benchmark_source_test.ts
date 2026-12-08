// The benchmark source's failure and the fx range a window needs.
import { assertEquals, assertInstanceOf } from "@std/assert";
import { BenchmarkFailure, fxRangeCovering } from "../../src/core/benchmark_source.ts";

Deno.test("EulerpoolBenchmarkSourceTest.testFxRangeCoversTheMissingDays", () => {
  assertEquals(fxRangeCovering(1).code, "1m");
  assertEquals(fxRangeCovering(31).code, "1m");
  assertEquals(fxRangeCovering(32).code, "3m");
  assertEquals(fxRangeCovering(300).code, "1y");
  assertEquals(fxRangeCovering(5000).code, "max");
});

Deno.test("benchmark source: a failure names only its reason", () => {
  const failure = new BenchmarkFailure("RATE_LIMITED");
  assertInstanceOf(failure, Error);
  assertEquals([failure.reason, failure.message, failure.name], ["RATE_LIMITED", "RATE_LIMITED", "BenchmarkFailure"]);
});
