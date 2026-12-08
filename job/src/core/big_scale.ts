// The scale of a java.math.BigDecimal, which a Dec (decimal.js) does not keep: `1521000.000` and `1521000` are one value
// to a Dec. The classic page writes some values with their scale (`BigDecimal.toPlainString`: the sort keys of its tables
// and group rows), so `decimal.ts` carries the scale beside the value through the arithmetic of a Dec, by the rules of
// BigDecimal (a decimal read from text has the scale of the text, a sum the larger scale of its addends, a product the sum
// of the scales, `toDecimalPlaces(n)` the scale n, ...). A Dec that was not made so has the scale of its plain digits,
// which is what `BigDecimal.valueOf(long)` and a stripped value have.
import { type Dec, SCALES } from "./decimal.ts";

/** The scale of a value: the one it was given, else the number of decimal places that its digits need. */
export function scaleOf(value: Dec): number {
  return SCALES.get(value) ?? Math.max(0, value.decimalPlaces());
}

/** A copy of the value with the scale; the value is the same (`movePointLeft`, `setScale` where the value stays). */
export function withScale(value: Dec, scale: number): Dec {
  const copy = value.plus(0);
  SCALES.set(copy, scale);
  return copy;
}

/** `BigDecimal.toPlainString()`: all digits, the scale as the number of decimal places. */
export function toPlainString(value: Dec): string {
  const scale = Math.max(0, scaleOf(value));
  // a BigDecimal has no negative zero
  return value.isZero() ? (scale > 0 ? "0." + "0".repeat(scale) : "0") : value.toFixed(scale);
}
