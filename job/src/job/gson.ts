// The part of Gson that the job's JSON files need, so that a file is the same text as the Java job writes and is read
// as strictly. Writing: `JsonObject.toString()` is compact, keeps the order of the properties and escapes only quotes,
// backslashes, control characters and U+2028/U+2029 (the writer is not HTML safe). Reading: strict JSON whose numbers keep
// their own text; every accessor throws where Gson's does (IllegalStateException, NumberFormatException, ...), so a
// caller that catches every error treats a file with a wrong shape as unusable.
import { type Dec, parseBigDecimal } from "../core/decimal.ts";
import { parseDate } from "../core/dates.ts";
import { isObject, type Json, type JsonObject, Num, parseStrict } from "../provider/provider_json.ts";

export type { Json, JsonObject };

/** The characters that a Gson writer with HTML safety (the default of `GsonBuilder.create()`) writes as escapes. */
const HTML_SAFE: Readonly<Record<string, string>> = {
  "<": "\\u003c",
  ">": "\\u003e",
  "&": "\\u0026",
  "=": "\\u003d",
  "'": "\\u0027",
};

/**
 * A JSON text of a string, as Gson's JsonWriter writes it. `htmlSafe` is the writer of `Gson.toJson` (the default of
 * `new GsonBuilder().create()`), which also escapes `<`, `>`, `&`, `=` and `'`; `JsonElement.toString()` does not.
 */
export function quote(value: string, htmlSafe = false): string {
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
    else if (c === "\u2028") out += "\\u2028";
    else if (c === "\u2029") out += "\\u2029";
    else if (htmlSafe && Object.hasOwn(HTML_SAFE, c)) out += HTML_SAFE[c];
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

/** `JsonElement.getAsLong`: a number is cut to a long (a text that is no integer goes through BigDecimal), a string must be one. */
export function asLong(value: Json | undefined): bigint {
  const text = asString(value);
  if (typeof value === "boolean") throw new TypeError("not an integer");
  const integer = /^[+-]?\d+$/.test(text) ? BigInt(text) : null;
  if (integer != null && integer === BigInt.asIntN(64, integer)) return integer;
  if (!(value instanceof Num)) throw new TypeError("not an integer");
  return BigInt.asIntN(64, BigInt(asBigDecimal(value).trunc().toFixed()));
}

/** `JsonElement.getAsBoolean`: a boolean, or a text that is "true" in any letter case. */
export function asBoolean(value: Json | undefined): boolean {
  if (typeof value === "boolean") return value;
  return asString(value).toLowerCase() === "true";
}

/** A value to write: texts, booleans, whole numbers, numbers with their own text, arrays and objects in order. */
export type Out = string | boolean | number | bigint | Num | null | readonly Out[] | Map<string, Out>;

/** The value of a parsed tree as a value to write, objects as ordered maps. */
export function toOut(value: Json): Out {
  if (Array.isArray(value)) return value.map(toOut);
  if (isObject(value)) return new Map(Object.entries(value).map(([name, member]) => [name, toOut(member)]));
  return value as Out;
}

/** The text of a whole number; a number beyond 2^53 is written with all its digits. */
function integerText(value: number | bigint): string {
  if (typeof value === "number" && !Number.isInteger(value)) throw new RangeError("not a whole number");
  return BigInt(value).toString();
}

function write(value: Out, indent: string): string {
  if (value === null) return "null";
  if (typeof value === "string") return quote(value, true);
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number" || typeof value === "bigint") return integerText(value);
  if (value instanceof Num) return value.text;
  const inner = indent + "  ";
  if (value instanceof Map) {
    // a member that is null is left out, as a writer that does not serialize nulls does
    const members = [...value].filter(([, member]) => member !== null)
      .map(([name, member]) => `${inner}${quote(name, true)}: ${write(member, inner)}`);
    return members.length === 0 ? "{}" : `{\n${members.join(",\n")}\n${indent}}`;
  }
  const items = value.map((item) => inner + write(item, inner));
  return items.length === 0 ? "[]" : `[\n${items.join(",\n")}\n${indent}]`;
}

/**
 * `new GsonBuilder().setPrettyPrinting().create().toJson(element)`: two spaces a level, `"name": value`, an empty array
 * or object as `[]` or `{}`, no line break at the end, HTML-safe escapes, no member that is null.
 */
export function prettyPrint(value: Out): string {
  return write(value, "");
}
