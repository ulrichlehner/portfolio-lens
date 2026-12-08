// decimal.js stands in for java.math.BigDecimal (design D5). These cases pin the behaviour the Java code relies on:
// MathContext.DECIMAL64 / DECIMAL128 (16 / 34 significant digits, HALF_EVEN) and the rounding modes in use.
import { assertEquals } from "@std/assert";
import { Decimal } from "decimal.js";

const DECIMAL64 = Decimal.clone({ precision: 16, rounding: Decimal.ROUND_HALF_EVEN });
const DECIMAL128 = Decimal.clone({ precision: 34, rounding: Decimal.ROUND_HALF_EVEN });

Deno.test("decimal: DECIMAL64 and DECIMAL128 division like BigDecimal", () => {
  // new BigDecimal(1).divide(new BigDecimal(3), MathContext.DECIMAL64) = 0.3333333333333333
  assertEquals(new DECIMAL64(1).div(3).toString(), "0.3333333333333333");
  assertEquals(new DECIMAL64(2).div(3).toString(), "0.6666666666666667");
  assertEquals(new DECIMAL128(1).div(3).toString(), "0." + "3".repeat(34));
});

Deno.test("decimal: setScale with HALF_UP, HALF_EVEN and DOWN like BigDecimal", () => {
  const scale = (value: string, places: number, mode: Decimal.Rounding) =>
    new Decimal(value).toDecimalPlaces(places, mode).toFixed(places);
  assertEquals(scale("2.345", 2, Decimal.ROUND_HALF_UP), "2.35");
  assertEquals(scale("-2.345", 2, Decimal.ROUND_HALF_UP), "-2.35");
  assertEquals(scale("2.345", 2, Decimal.ROUND_HALF_EVEN), "2.34");
  assertEquals(scale("2.355", 2, Decimal.ROUND_HALF_EVEN), "2.36");
  assertEquals(scale("2.349", 2, Decimal.ROUND_DOWN), "2.34");
  assertEquals(scale("-2.349", 2, Decimal.ROUND_DOWN), "-2.34");
});

Deno.test("decimal: exact sums where binary floating point drifts", () => {
  assertEquals(0.1 + 0.2 === 0.3, false);
  assertEquals(new Decimal("0.1").plus("0.2").equals("0.3"), true);
});
