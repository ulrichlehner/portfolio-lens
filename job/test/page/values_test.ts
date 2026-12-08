// The formats of the page values (java.text.DecimalFormat "0.00%" and the like). No Java test class of its own.
import { assertEquals } from "@std/assert";
import { Values } from "../../src/page/values.ts";

Deno.test("Values.Percent: two decimals, half-even on the exact value of the double", () => {
  assertEquals(Values.Percent.format(0.5), "50.00%");
  assertEquals(Values.Percent.format(0), "0.00%");
  assertEquals(Values.Percent.format(1), "100.00%");
  assertEquals(Values.Percent2.format(0.12345), "12.35%");
  assertEquals(Values.Percent2.format(0.00005), "0.01%");
  assertEquals(Values.Percent2.format(0.000025), "0.00%");
  // exactly half of a hundredth of a percent: the even neighbour
  assertEquals(Values.Percent2.format(0.00125), "0.12%");
  assertEquals(Values.Percent2.format(0.00375), "0.38%");
});

Deno.test("Values.Percent: signs, subnormal numbers and very large numbers", () => {
  assertEquals(Values.Percent.format(-0.5), "-50.00%");
  assertEquals(Values.Percent.format(-0), "-0.00%");
  assertEquals(Values.Percent.format(Number.MIN_VALUE), "0.00%");
  assertEquals(Values.Percent.format(1e17), "10000000000000000000.00%");
});

Deno.test("Values.Money, Date and DateTime", () => {
  assertEquals(Values.Money.format({ currencyCode: "EUR", amount: 123456 }), "EUR 1,234.56");
  assertEquals(Values.Money.format({ currencyCode: "EUR", amount: -5 }), "EUR -0.05");
  assertEquals(Values.Money.format({ currencyCode: "USD", amount: 100000000 }), "USD 1,000,000.00");
  assertEquals(Values.Date.format("2026-01-15"), "2026-01-15");
  assertEquals(Values.DateTime.format("2026-03-01T13:05:59"), "2026-03-01 13:05");
});
