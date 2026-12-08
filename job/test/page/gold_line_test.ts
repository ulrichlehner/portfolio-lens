// Port of GoldLineTest: the line against gold in the lead card (change lead-chart-and-gold, D3), on invented figures.
import { assert, assertFalse } from "@std/assert";
import type { AfterTax, BeforeTax } from "../../src/core/benchmark_comparison.ts";
import { Dec } from "../../src/core/decimal.ts";
import { goldLine } from "../../src/page/overview_section.ts";

const d = (value: string) => new Dec(value);

/** `new BeforeTax(beforeTax, earned, capital, totalWeight)`: weighed by the capital itself, nothing left out. */
const beforeTax = (before: string, earned: string, capital: string, totalWeight: string): BeforeTax => ({
  beforeTax: d(before),
  earned: d(earned),
  capital: d(capital),
  comparedWeight: d(capital),
  totalWeight: d(totalWeight),
  taxesPaid: d("0"),
  unrealized: d("0"),
  items: [],
  leftOut: new Map(),
});

function line(gold: BeforeTax, after: AfterTax | null, benchmarkCoverage: string): string {
  const out: string[] = [];
  goldLine(out, gold, after, "EUR", d(benchmarkCoverage));
  return out.join("");
}

Deno.test("GoldLineTest.testAheadAfterTaxes", () => {
  // the portfolio earned 1,200 on 10,000, gold 1,000; after taxes 900 against 750
  const html = line(beforeTax("1200", "1000", "10000", "10000"), {
    portfolio: d("900"),
    benchmark: d("750"),
    capital: d("10000"),
  }, "1");
  assert(html.includes('<span class="good up">Ahead of gold by EUR 150.00 and 1.50 '), html);
  assert(html.includes("after taxes</span>"), html);
  assertFalse(html.includes("lead-cov"), html);
});

Deno.test("GoldLineTest.testBehindBeforeTaxesWithOtherCoverage", () => {
  // no tax rate: before taxes; gold prices cover 60% of the capital, the benchmark all of it
  const html = line(beforeTax("500", "800", "6000", "10000"), null, "1");
  assert(html.includes('<span class="bad down">Behind gold by EUR 300.00 and 5.00 '), html);
  assert(html.includes("before taxes</span>"), html);
  assert(html.includes('<span class="lead-cov">compares 60% of the value in your instruments</span>'), html);
});

Deno.test("GoldLineTest.testEven", () => {
  const html = line(beforeTax("500", "500", "10000", "10000"), null, "1");
  assert(html.includes('<span class="even">Even with gold before taxes</span>'), html);
});
