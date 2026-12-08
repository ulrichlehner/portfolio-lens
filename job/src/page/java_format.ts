// What `String.format(Locale.ROOT, "%.<n>f", value)` writes for a double (JDK 21). Formatter rounds half up on the
// shortest decimal digits of the double (the ones `Double.toString` shows), not on its exact binary value as
// `toFixed` does: 0.05 is "0.1" and 2.675 is "2.7". A negative number that rounds to zero keeps its sign.
import { Dec } from "../core/decimal.ts";

export function formatFixed(value: number, digits: number): string {
  if (Number.isNaN(value)) return "NaN";
  if (!Number.isFinite(value)) return value > 0 ? "Infinity" : "-Infinity";
  const negative = value < 0 || Object.is(value, -0);
  // String(number) is the shortest text that reads back as the number, like Double.toString's digits
  const text = new Dec(String(Math.abs(value))).toFixed(digits, Dec.ROUND_HALF_UP);
  return negative ? "-" + text : text;
}
