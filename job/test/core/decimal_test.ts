// decimal.js stands in for java.math.BigDecimal (design D5). These cases pin the behaviour the Java code relies on:
// MathContext.DECIMAL64 / DECIMAL128 (16 / 34 significant digits, HALF_EVEN) and the rounding modes in use.
import { assertEquals } from "@std/assert";
import { Decimal } from "decimal.js";
import { toPlainString } from "../../src/core/big_scale.ts";
import { Dec, decOfText } from "../../src/core/decimal.ts";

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

Deno.test("decimal: a product rounded to a MathContext has the scale BigDecimal gives it", () => {
  const D64 = Dec.clone({ precision: 16, rounding: Dec.ROUND_HALF_EVEN });
  const product = (a: string, b: string) => toPlainString(new D64(decOfText(a)).mul(decOfText(b)));
  // BigDecimal.multiply(x, MathContext.DECIMAL64).toPlainString(), from Java 21
  assertEquals(product("1", "1.0123456789012345678"), "1.012345678901235");
  assertEquals(product("1.000", "1.05000000000000000000"), "1.050000000000000");
  assertEquals(product("9.9999999999999999999", "1"), "10.00000000000000");
  assertEquals(product("123456789012", "123456789"), "15241578751672000000");
  assertEquals(product("0", "1.000000000000000000000"), "0.000000000000000000000");
  // an exact product within the precision keeps the sum of the scales
  assertEquals(product("1.5", "1.25"), "1.875");
  assertEquals(toPlainString(decOfText("1.50").mul(decOfText("2.0"))), "3.000");
});
