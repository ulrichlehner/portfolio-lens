// The held positions for "What should I do?" (change add-action-plan, design D5) on invented values.
import { assertEquals } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import { type Held, InstrumentReturns } from "../../src/core/instrument_returns.ts";
import { highsOf, historyOf, positionsOf } from "../../src/core/positions.ts";
import type { Holding, Holdings, Instrument } from "../../src/source/pp_model.ts";

const d = (value: string) => new Dec(value);
const held = (ttwror: string | null, opening = "100", closing = "100"): Held => ({
  openingValue: d(opening),
  closingValue: d(closing),
  ttwror: ttwror == null ? null : d(ttwror),
});
const interval = (opening: string, closing: string, entries: Record<string, Held>) => ({
  opening,
  closing,
  instruments: new Map(Object.entries(entries)),
});

const holding = (uuid: string, shares: string | null, value: string, type = "instrument"): Holding => ({
  type,
  uuid,
  name: "Name " + uuid,
  shares: shares == null ? null : d(shares),
  price: { value: d("1"), currency: "USD", date: "2026-07-17" },
  valuation: { value: d(value), currency: "EUR" },
  weight: d("0"),
  localValuation: null,
});
const holdings = (...items: Holding[]): Holdings => ({
  date: "2026-07-20",
  reportingCurrency: "EUR",
  totalAssets: { value: d("0"), currency: "EUR" },
  items,
});
const instrument = (uuid: string, isin: string | null): Instrument => ({
  uuid,
  name: "Name " + uuid,
  currencyCode: "EUR",
  isin,
  wkn: null,
  tickerSymbol: null,
});

Deno.test("positions: the price history links back from today with each interval's return", () => {
  const returns = new InstrumentReturns([
    interval("2026-05-20", "2026-06-20", { a: held("0.25") }),
    interval("2026-06-20", "2026-07-20", { a: held("-0.2") }),
  ]);
  assertEquals(historyOf("a", "2026-07-20", 100, returns), [
    { date: "2026-05-20", price: 100 },
    { date: "2026-06-20", price: 125 },
    { date: "2026-07-20", price: 100 },
  ]);
});

Deno.test("positions: the history stops at an interval without a return or not held throughout", () => {
  const returns = new InstrumentReturns([
    interval("2026-04-20", "2026-05-20", { a: held("0.1") }),
    interval("2026-05-20", "2026-06-20", { a: held(null) }),
    interval("2026-06-20", "2026-07-20", { a: held("0.25") }),
  ]);
  assertEquals(historyOf("a", "2026-07-20", 125, returns), [
    { date: "2026-06-20", price: 100 },
    { date: "2026-07-20", price: 125 },
  ]);
  const bought = new InstrumentReturns([interval("2026-06-20", "2026-07-20", { a: held("0.1", "0", "110") })]);
  assertEquals(historyOf("a", "2026-07-20", 110, bought), [{ date: "2026-07-20", price: 110 }]);
  assertEquals(historyOf("a", "2026-07-20", 110, null), [{ date: "2026-07-20", price: 110 }]);
});

Deno.test("positions: held instruments with shares, their ISIN, price and highest price", () => {
  const returns = new InstrumentReturns([
    interval("2026-05-20", "2026-06-20", { a: held("0.48") }),
    interval("2026-06-20", "2026-07-20", { a: held("-0.4") }),
  ]);
  const positions = positionsOf(
    holdings(
      holding("a", "10", "888"),
      holding("b", "4", "400"),
      holding("cash", null, "50", "cash-account"),
      holding("c", "0", "0"),
    ),
    [{ ...instrument("a", "US0000000001"), tickerSymbol: "AAA.X", wkn: "A00001" }, instrument("b", null)],
    returns,
    new Map([["b", { date: "2026-03-01", price: 130 }]]),
  );
  assertEquals(positions.map((p) => p.uuid), ["a", "b"]);
  const [a, b] = positions;
  assertEquals(a.isin, "US0000000001");
  assertEquals(a.price, 88.8);
  assertEquals(a.history.map((p) => p.price), [100, 148, 88.8]);
  assertEquals(a.high, { date: "2026-06-20", price: 148 });
  assertEquals([a.symbol, a.wkn], ["AAA.X", "A00001"]);
  assertEquals([b.isin, b.symbol, b.wkn], [null, null, null]);
  assertEquals(b.high, { date: "2026-03-01", price: 130 }, "a higher price of an earlier run counts");
  assertEquals(highsOf(positions).get("a"), { date: "2026-06-20", price: 148 });
  assertEquals(highsOf(positions).has("cash"), false);
});
