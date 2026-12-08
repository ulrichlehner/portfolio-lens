// The helpers of the provider clients: exact numbers, the Java trim and the case-insensitive comparison.
import { assertEquals, assertThrows } from "@std/assert";
import {
  equalsIgnoreCase,
  javaTrim,
  Num,
  number,
  parseStrict,
  plainString,
  text,
} from "../../src/provider/provider_json.ts";

Deno.test("provider json: moving the point keeps the decimal places of the text, like BigDecimal", () => {
  assertEquals(plainString("60.0", 2), "0.600");
  assertEquals(plainString("120", 2), "1.20");
  assertEquals(plainString("-2.5", 2), "-0.025");
  assertEquals(plainString("1e-25", 2), "0.000000000000000000000000001");
  assertEquals(plainString("1E3", 2), "10");
  assertEquals(plainString("0", 2), "0.00");
  assertEquals(plainString("-0", 2), "0.00");
  assertEquals(plainString("1234.5", 0), "1234.5");
  assertEquals(plainString("1e3", 0), "1000");
});

Deno.test("provider json: numbers keep their text and a value of the wrong type throws", () => {
  const json = parseStrict('{"a":1.50,"b":"x","c":null}') as Record<string, unknown>;
  assertEquals((json["a"] as Num).text, "1.50");
  assertEquals(number(json as never, "a")?.text, "1.50");
  assertEquals(number(json as never, "c"), null);
  assertEquals(number(json as never, "missing"), null);
  assertEquals(text(json as never, "b"), "x");
  assertThrows(() => text(json as never, "a"), RangeError);
  assertThrows(() => number(json as never, "b"), RangeError);
  assertThrows(() => parseStrict("[] []"), SyntaxError);
});

Deno.test("provider json: trim and case-insensitive comparison follow Java", () => {
  assertEquals(javaTrim("\u0001 a b\t\n"), "a b");
  assertEquals(javaTrim(" a "), " a ");
  assertEquals(javaTrim("  "), "");
  assertEquals(equalsIgnoreCase("Ab1", "aB1"), true);
  assertEquals(equalsIgnoreCase("Ab1", "aB2"), false);
  assertEquals(equalsIgnoreCase("Ab1", null), false);
});
