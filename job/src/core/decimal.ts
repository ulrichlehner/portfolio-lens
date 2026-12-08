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
