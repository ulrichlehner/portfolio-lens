// Port of CashShareTest: the cash share next to a comparison (change benchmark-best-practice, spec "Benchmark fit").
import { assertEquals } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import { without } from "../../src/page/performance_input.ts";
import { PerformanceSection } from "../../src/page/performance_section.ts";

function section(share: Dec | null): PerformanceSection {
  const input = without("NO_TRADES", null, "EUR", "NOT_CONFIGURED", null, null, null);
  return new PerformanceSection(input, { kinds: [], leftOut: new Map() }, share);
}

Deno.test("CashShareTest.testCashHeld", () => {
  // spec "Cash held": 8 % of the value is cash
  assertEquals(section(new Dec("0.08")).cashNote(), " · cash 8% of the value, the benchmark holds none");
});

Deno.test("CashShareTest.testLittleCashIsNotNamed", () => {
  assertEquals(section(new Dec("0.049")).cashNote(), "");
  assertEquals(section(null).cashNote(), "");
});
