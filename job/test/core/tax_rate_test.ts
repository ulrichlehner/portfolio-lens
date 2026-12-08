// Port of the tax rate test of BenchmarkComparisonTest, on invented bookings.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import type { PeriodResult } from "../../src/core/performance_analysis.ts";
import { inferTaxRate, taxRateOf } from "../../src/core/tax_rate.ts";
import type { InstrumentPerformance } from "../../src/source/pp_model.ts";

const d = (value: string) => new Dec(value);
const zero = d("0");

function perf(uuid: string, realized: string, taxes: string | null): InstrumentPerformance {
  return {
    uuid,
    name: "Name " + uuid,
    currencyCode: "EUR",
    valuation: null,
    gains: {
      realizedCapitalGains: d(realized),
      realizedForexGains: zero,
      unrealizedCapitalGains: zero,
      unrealizedForexGains: zero,
    },
    income: null,
    expenses: taxes == null ? null : { fees: zero, taxes: d(taxes) },
    moneyWeighted: null,
    timeWeighted: null,
    risk: null,
  } as unknown as InstrumentPerformance;
}

/** Only the instruments count for the inference. */
const history = (items: InstrumentPerformance[]) =>
  ({ instruments: items.map((performance) => ({ performance })) }) as unknown as PeriodResult;

Deno.test("BenchmarkComparisonTest.testTaxRateFromBookingsSetOrNone", () => {
  // ratios 27.5 %, 29 % and 13 % have the median 27.5 %, the Austrian flat rate; taxes without a base do not count
  const h = history([
    perf("u-1", "1000", "275"),
    perf("u-2", "1000", "290"),
    perf("u-3", "1000", "130"),
    perf("u-4", "0", "150"),
  ]);
  const inferred = taxRateOf(null, h)!;
  assert(inferred.rate.eq("0.275"));
  assertEquals(inferred.name, "Austrian capital gains tax");
  assertFalse(inferred.set);
  const other = taxRateOf(null, history([perf("u-1", "1000", "150")]))!;
  assert(other.rate.eq("0.15"));
  assertEquals(other.name, null);
  const set = taxRateOf(d("0.185"), h)!;
  assert(set.rate.eq("0.185"));
  assert(set.set);
  assertEquals(taxRateOf(null, history([perf("u-2", "4000", null)])), null);
});

Deno.test("tax rate: the median of an even count is the mean of the middle two", () => {
  const rate = inferTaxRate(
    history([perf("a", "1000", "100"), perf("b", "1000", "120"), perf("c", "1000", "50"), perf("d", "1000", "400")]),
  )!;
  assert(rate.rate.eq("0.11"));
  assertEquals(rate.name, null);
});

Deno.test("tax rate: near the German rate takes it, the inferred rate is capped at one half", () => {
  assertEquals(inferTaxRate(history([perf("a", "1000", "262")]))!.name, "German flat tax with solidarity surcharge");
  assert(inferTaxRate(history([perf("a", "1000", "900")]))!.rate.eq("0.5"));
  assertEquals(taxRateOf(null, null), null);
});
