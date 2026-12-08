// The decimal type that stands in for java.math.BigDecimal (design D5), and JSON parsing that keeps every number
// exact, as Gson does when the Java code asks for a BigDecimal.
import { Decimal } from "decimal.js";

/**
 * Decimals for sums and differences of amounts: 100 significant digits, enough that adding and subtracting stay
 * exact like BigDecimal's. Rounding follows the Java code where it rounds.
 */
export const Dec = Decimal.clone({ precision: 100, rounding: Decimal.ROUND_HALF_EVEN });
export type Dec = Decimal;

/** A parsed JSON value whose numbers are exact decimals, read from the number's own text. */
export type Json = null | boolean | string | Decimal | Json[] | { [key: string]: Json };

/** Parses JSON text; every number becomes a decimal of its exact text. Throws SyntaxError like JSON.parse. */
export function parseJson(text: string): Json {
  const reviver = (_key: string, value: unknown, context?: { source?: string }) =>
    typeof value === "number" ? new Dec(context?.source ?? String(value)) : value;
  return JSON.parse(text, reviver as (key: string, value: unknown) => unknown) as Json;
}

export function isDecimal(value: unknown): value is Decimal {
  return Decimal.isDecimal(value);
}

/** BigDecimal's grammar: an optional sign, digits with at most one point, an optional exponent; no spaces. */
const BIG_DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/** The decimal of a text as `new BigDecimal(text)` reads it; null where that throws NumberFormatException. */
export function parseBigDecimal(text: string): Decimal | null {
  return BIG_DECIMAL.test(text) ? new Dec(text) : null;
}

/** MathContext.DECIMAL128: 34 significant digits, half-even. */
export const DECIMAL128 = Decimal.clone({ precision: 34, rounding: Decimal.ROUND_HALF_EVEN });

/**
 * BigDecimal.toString() of a decimal: plain digits, or scientific notation (`1.5E-7`) where the exponent is below -6.
 * A decimal does not remember trailing zeros, so the scale is the number of decimal places that the value needs.
 */
export function bigDecimalString(value: Decimal): string {
  const plain = value.toFixed();
  const negative = plain.startsWith("-");
  const [integer, fraction = ""] = (negative ? plain.substring(1) : plain).split(".");
  const unscaled = (integer + fraction).replace(/^0+(?=.)/, "");
  const adjusted = unscaled.length - 1 - fraction.length;
  if (adjusted >= -6) return plain;
  const mantissa = unscaled.length > 1 ? `${unscaled[0]}.${unscaled.substring(1)}` : unscaled;
  return `${negative ? "-" : ""}${mantissa}E${adjusted}`;
}
