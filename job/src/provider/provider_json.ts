// Helpers of the provider clients: strict JSON that keeps a number's own text, typed field access that throws on a value
// of the wrong type (Java: IllegalArgumentException), and the string operations of the Java code that differ from
// TypeScript's.

/** A JSON number as written, so that its decimal places survive. */
export class Num {
  constructor(readonly text: string) {}
}

export type Json = null | boolean | string | Num | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };

/** Strict JSON; a throw where the text is not exactly one JSON value. */
export function parseStrict(body: string): Json {
  const reviver = (_key: string, value: unknown, context?: { source?: string }) =>
    typeof value === "number" ? new Num(context?.source ?? String(value)) : value;
  return JSON.parse(body, reviver as (key: string, value: unknown) => unknown) as Json;
}

export const isObject = (value: unknown): value is JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Num);

export const field = (row: JsonObject, name: string): Json | undefined =>
  Object.hasOwn(row, name) ? row[name] : undefined;

/** A string field; null where absent or null. A value of another type throws (IllegalArgumentException). */
export function text(row: JsonObject, name: string): string | null {
  const value = field(row, name);
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new RangeError("not text");
  return value;
}

/** A number field; null where absent or null. A value of another type throws (IllegalArgumentException). */
export function number(row: JsonObject, name: string): Num | null {
  const value = field(row, name);
  if (value === undefined || value === null) return null;
  if (!(value instanceof Num)) throw new RangeError("not a number");
  return value;
}

/** Like {@link text}, but a value of another type counts as absent. */
export function optionalText(row: JsonObject, name: string): string | null {
  const value = field(row, name);
  return typeof value === "string" ? value : null;
}

/** Like {@link number}, but a value of another type counts as absent. */
export function optionalNumber(row: JsonObject, name: string): Num | null {
  const value = field(row, name);
  return value instanceof Num ? value : null;
}

/**
 * BigDecimal.movePointLeft(places).toPlainString() of a JSON number: the decimal places of the text are kept, so 60.0
 * becomes 0.600 and 120 becomes 1.20.
 */
export function plainString(numberText: string, places: number): string {
  const match = /^(-?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(numberText)!;
  const fraction = match[3] ?? "";
  const unscaled = BigInt(match[2] + fraction || "0");
  const scale = fraction.length - Number(match[4] ?? 0) + places;
  let digits = unscaled.toString();
  if (scale <= 0) digits += "0".repeat(-scale);
  else {
    digits = digits.padStart(scale + 1, "0");
    digits = `${digits.substring(0, digits.length - scale)}.${digits.substring(digits.length - scale)}`;
  }
  return (unscaled === 0n ? "" : match[1]) + digits;
}

/** String.trim: removes every character up to the space. */
export function javaTrim(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value.charCodeAt(start) <= 0x20) start++;
  while (end > start && value.charCodeAt(end - 1) <= 0x20) end--;
  return value.substring(start, end);
}

/** String.equalsIgnoreCase. */
export const equalsIgnoreCase = (a: string, b: string | null) =>
  b != null && a.length === b.length && (a.toUpperCase() === b.toUpperCase() || a.toLowerCase() === b.toLowerCase());
