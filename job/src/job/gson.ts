// The part of Gson that the job's JSON files need, so that a file is the same text as the Java job writes and is read
// as strictly. Writing: `JsonObject.toString()` is compact, keeps the order of the properties and escapes only quotes,
// backslashes, control characters and U+2028/U+2029 (the writer is not HTML safe). Reading: strict JSON whose numbers keep
// their own text; every accessor throws where Gson's does (IllegalStateException, NumberFormatException, ...), so a
// caller that catches every error treats a file with a wrong shape as unusable.
import { type Dec, parseBigDecimal } from "../core/decimal.ts";
import { parseDate } from "../core/dates.ts";
import { isObject, type Json, type JsonObject, Num, parseStrict } from "../provider/provider_json.ts";

export type { Json, JsonObject };

/** A JSON text of a string, as Gson's JsonWriter writes it. */
export function quote(value: string): string {
  let out = '"';
  for (const c of value) {
    const code = c.charCodeAt(0);
    if (c === '"') out += '\\"';
    else if (c === "\\") out += "\\\\";
    else if (c === "\t") out += "\\t";
    else if (c === "\b") out += "\\b";
    else if (c === "\n") out += "\\n";
    else if (c === "\r") out += "\\r";
    else if (c === "\f") out += "\\f";
    else if (code < 0x20) out += "\\u" + code.toString(16).padStart(4, "0");
    else if (c === " ") out += "\\u2028";
    else if (c === " ") out += "\\u2029";
    else out += c;
  }
  return out + '"';
}

/** The root of a text, which must be a JSON object. */
export function parseObject(text: string): JsonObject {
  const root = parseStrict(text);
  if (!isObject(root)) throw new TypeError("not an object");
  return root;
}

/** `JsonObject.get(name)`: undefined where the property is absent. */
export const get = (object: JsonObject, name: string): Json | undefined =>
  Object.hasOwn(object, name) ? object[name] : undefined;

/** `JsonElement.getAsString`: a string, a number or a boolean as text. */
export function asString(value: Json | undefined): string {
  if (typeof value === "string") return value;
  if (value instanceof Num) return value.text;
  if (typeof value === "boolean") return String(value);
  throw new TypeError("not a primitive");
}

/** `JsonElement.getAsInt`: a number is cut to an integer, a string must be one. */
export function asInt(value: Json | undefined): number {
  if (value instanceof Num) return asBigDecimal(value).trunc().toNumber();
  const text = asString(value);
  if (typeof value === "boolean" || !/^[+-]?\d+$/.test(text)) throw new TypeError("not an integer");
  return Number(text);
}

/** `JsonElement.getAsBigDecimal`. */
export function asBigDecimal(value: Json | undefined): Dec {
  if (typeof value === "boolean") throw new TypeError("not a number");
  const parsed = parseBigDecimal(asString(value));
  if (parsed == null) throw new TypeError("not a decimal");
  return parsed;
}

/** `LocalDate.parse(element.getAsString())`. */
export function asDate(value: Json | undefined): string {
  const date = parseDate(asString(value));
  if (date == null) throw new TypeError("not a date");
  return date;
}

/** `JsonElement.getAsJsonObject`. */
export function asObject(value: Json | undefined): JsonObject {
  if (!isObject(value)) throw new TypeError("not an object");
  return value;
}

/** `JsonElement.getAsJsonArray`. */
export function asArray(value: Json | undefined): readonly Json[] {
  if (!Array.isArray(value)) throw new TypeError("not an array");
  return value;
}
