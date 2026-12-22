// Port of BenchmarkPricesTest, on invented prices.
import { assert, assertEquals } from "@std/assert";
import { BenchmarkPrices } from "../../src/core/benchmark_prices.ts";
import { Dec } from "../../src/core/decimal.ts";

const d = (value: string) => new Dec(value);
const eur = (prices: Record<string, Dec>) => new BenchmarkPrices(prices, "EUR", "EUR", {});

Deno.test("BenchmarkPricesTest.testWeekendOpeningUsesFriday", () => {
  // 2026-03-01 is a Sunday
  const prices = eur({ "2026-02-27": d("100"), "2026-05-20": d("110") });
  assert(prices.priceOn("2026-03-01")!.eq(100));
  assert(prices.returnBetween("2026-03-01", "2026-05-20")!.eq("0.1"));
});

Deno.test("BenchmarkPricesTest.testWindowBeforeHistoryIsUndefined", () => {
  const prices = eur({ "2026-01-05": d("100"), "2026-05-20": d("110") });
  assertEquals(prices.returnBetween("2025-12-31", "2026-05-20"), null);
});

Deno.test("BenchmarkPricesTest.testPriceOlderThanSevenDaysIsUndefined", () => {
  const prices = eur({ "2026-01-05": d("100"), "2026-03-01": d("110") });
  assert(prices.priceOn("2026-01-12") != null);
  assertEquals(prices.priceOn("2026-01-13"), null);
  // closing price too old
  assertEquals(prices.returnBetween("2026-01-05", "2026-03-20"), null);
});

Deno.test("BenchmarkPricesTest.testConversionUsesTheRateOfThePriceDay", () => {
  // a price on Friday with the Friday rate, although the date asked for is the Sunday
  const prices = new BenchmarkPrices({ "2026-02-27": d("100"), "2026-05-20": d("100") }, "USD", "EUR", {
    "2026-02-26": d("0.80"),
    "2026-02-27": d("0.90"),
    "2026-03-02": d("0.50"),
    "2026-05-20": d("0.99"),
  });
  assert(prices.priceOn("2026-03-01")!.eq(90));
  assert(prices.returnBetween("2026-03-01", "2026-05-20")!.eq("0.1"));
});

Deno.test("BenchmarkPricesTest.testMissingRateIsUndefined", () => {
  const prices = new BenchmarkPrices({ "2026-02-27": d("100") }, "USD", "EUR", { "2026-03-02": d("0.9") });
  assertEquals(prices.priceOn("2026-02-27"), null);
});

Deno.test("BenchmarkPricesTest.testLastPriceDate", () => {
  assertEquals(eur({ "2026-02-27": d("1"), "2026-05-20": d("1") }).lastPriceDate(), "2026-05-20");
  assertEquals(eur({}).lastPriceDate(), null);
});

Deno.test("ReviewSignalsTest.testBenchmarkMaxDrawdownOfAKnownSeries", () => {
  // peak 120 falls to 90 (25 %), recovers to 130, falls to 117 (10 %)
  const prices = eur({
    "2026-01-02": d("100"),
    "2026-01-05": d("120"),
    "2026-01-06": d("90"),
    "2026-01-07": d("130"),
    "2026-01-08": d("117"),
  });
  assert(prices.maxDrawdown("2026-01-02", "2026-01-08")!.eq("0.25"));
  // from the peak on only the later fall counts
  assert(prices.maxDrawdown("2026-01-07", "2026-01-08")!.eq("0.1"));
  assertEquals(prices.maxDrawdown("2025-06-01", "2026-01-08"), null);
  assertEquals(prices.firstPriceDate(), "2026-01-02");
  assertEquals(eur({}).firstPriceDate(), null);
});

Deno.test("benchmark prices: the last usable day ends with the exchange rates", () => {
  assertEquals(eur({ "2026-12-01": d("1"), "2026-12-11": d("1") }).lastUsableDate(), "2026-12-11");
  assertEquals(eur({}).lastUsableDate(), null);
  const prices = { "2026-12-01": d("1"), "2026-12-08": d("1"), "2026-12-09": d("1"), "2026-12-21": d("1") };
  const converted = new BenchmarkPrices(prices, "USD", "EUR", { "2026-12-01": d("0.9") });
  assertEquals(converted.lastUsableDate(), "2026-12-08");
  assertEquals(new BenchmarkPrices(prices, "USD", "EUR", {}).lastUsableDate(), null);
});
