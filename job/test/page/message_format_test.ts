// The subset of java.text.MessageFormat that the page texts use. No Java test class of its own.
import { assertEquals } from "@std/assert";
import { format, formatNumber } from "../../src/page/message_format.ts";

Deno.test("MessageFormat: plain arguments, numbers and a placeholder without argument", () => {
  assertEquals(format("{0} of {1}", 2, 10), "2 of 10");
  assertEquals(format("{0}: {1}", "name", 1234567), "name: 1,234,567");
  assertEquals(format("{0} and {2}", "a", "b"), "a and {2}");
  assertEquals(format("none"), "none");
});

Deno.test("MessageFormat: numbers are grouped, rounded half-even to three decimals and signed", () => {
  assertEquals(formatNumber(1234.5678), "1,234.568");
  assertEquals(formatNumber(0.0015), "0.002");
  assertEquals(formatNumber(-1234), "-1,234");
  assertEquals(formatNumber(-0.0001), "-0");
  assertEquals(formatNumber(-0), "-0");
  assertEquals(formatNumber(-0.4, true), "-0");
  assertEquals(formatNumber(2.5, true), "2");
  assertEquals(formatNumber(3.5, true), "4");
  assertEquals(format("{0,number,integer} / {0,number}", 1234.5), "1,234 / 1,234.5");
});

Deno.test("MessageFormat: choices, with nested arguments", () => {
  const pattern = "{0,choice,0#no item|1#one item|1<{0} items}";
  assertEquals(format(pattern, 0), "no item");
  assertEquals(format(pattern, 1), "one item");
  assertEquals(format(pattern, 2), "2 items");
  assertEquals(format(pattern, -3), "no item");
});

Deno.test("MessageFormat: single quotes quote text and two of them are one quote", () => {
  assertEquals(format("it''s {0}", "ok"), "it's ok");
  assertEquals(format("'{0}' is {0}", "x"), "{0} is x");
});
