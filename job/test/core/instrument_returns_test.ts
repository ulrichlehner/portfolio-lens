// The instruments' returns per interval and the linked return of a group, on invented figures.
import { assertAlmostEquals, assertEquals } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import { type Held, InstrumentReturns, intervalOf } from "../../src/core/instrument_returns.ts";
import type { InstrumentPerformances } from "../../src/source/pp_model.ts";

const d = (value: string) => new Dec(value);
const held = (opening: string, closing: string, ttwror: string | null): Held => ({
  openingValue: d(opening),
  closingValue: d(closing),
  ttwror: ttwror == null ? null : d(ttwror),
});

const returns = new InstrumentReturns([
  {
    opening: "2026-01-20",
    closing: "2026-02-20",
    instruments: new Map([["a", held("3000", "3060", "0.02")], ["b", held("1000", "1060", "0.06")]]),
  },
  {
    opening: "2026-02-20",
    closing: "2026-03-20",
    instruments: new Map([["a", held("3060", "3060", null)], ["b", held("1000", "0", "0.5")]]),
  },
]);

Deno.test("instrument returns: a group is weighted by the opening values and linked over intervals", () => {
  assertEquals(returns.size(), 2);
  assertAlmostEquals(returns.groupReturn(["a", "b"], "2026-01-20", "2026-02-20")!, 0.03, 1e-12);
  assertAlmostEquals(returns.groupReturn(["b"], "2026-01-20", "2026-02-20")!, 0.06, 1e-12);
});

Deno.test("instrument returns: no return when sold, without a return, or an interval is missing", () => {
  // b was sold and a has no return in the second interval
  assertEquals(returns.groupReturn(["a", "b"], "2026-01-20", "2026-03-20"), null);
  assertEquals(returns.groupReturn(["a"], "2026-02-20", "2026-02-20"), null);
  assertEquals(returns.groupReturn(["a"], "2026-01-01", "2026-02-20"), null);
  assertEquals(returns.groupReturn(["a"], "2026-01-20", "2026-03-01"), null);
});

Deno.test("instrument returns: an interval from PP's instrument performances", () => {
  const perf = {
    openingDate: "2026-01-20",
    closingDate: "2026-02-20",
    reportingCurrency: "EUR",
    items: [
      { uuid: "a", valuation: { openingValue: d("100"), closingValue: d("110") }, timeWeighted: { ttwror: d("0.1") } },
      { uuid: "b", valuation: { openingValue: d("100"), closingValue: d("110") }, timeWeighted: null },
      { uuid: "c", valuation: null },
    ],
  } as unknown as InstrumentPerformances;
  const interval = intervalOf(perf);
  assertEquals([...interval.instruments.keys()], ["a", "b"]);
  assertEquals(interval.instruments.get("b")!.ttwror, null);
  assertAlmostEquals(
    new InstrumentReturns([interval]).groupReturn(["a", "b"], "2026-01-20", "2026-02-20")!,
    0.1,
    1e-12,
  );
});
