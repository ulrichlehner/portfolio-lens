// What `String.format` and string concatenation of doubles write in the Java test support (`Locale.ROOT`), for the
// synthetic answers: the digits of a double are rounded half up, not from its exact binary value as `toFixed` does.
import { Dec } from "../../src/core/decimal.ts";

/** `String.format(Locale.ROOT, "%.<digits>f", value)`. */
export function fixed(value: number, digits: number): string {
  if (!Number.isFinite(value)) throw new RangeError("not finite");
  const text = new Dec(String(value)).toFixed(digits, Dec.ROUND_HALF_UP);
  // Java writes -0.00 as -0.00 too, for a negative value that rounds to zero
  return text.startsWith("-") || !(value < 0) ? text : "-" + text;
}

/** `Double.toString` for the values of the synthetic answers (below 10^7 in size): a whole number has `.0`. */
export function javaDouble(value: number): string {
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

/** `String.format("%0<width>d", value)`. */
export const padded = (value: number, width: number): string => String(value).padStart(width, "0");
