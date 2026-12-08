// Port of io.portfoliolens.testing.SchemaCheck: checks JSON against the subset of JSON Schema that the page data schema
// uses: type, required, properties, additionalProperties, items, enum and pattern. A small check instead of a new
// dependency (change add-page-data-contract, design D7).
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
type Schema = { [key: string]: JsonValue };

/** The paths that break the schema; empty when the value passes. */
export function problems(schema: Schema, value: JsonValue): string[] {
  const out: string[] = [];
  check("$", schema, value, out);
  return out;
}

const isObject = (value: JsonValue | undefined): value is { [key: string]: JsonValue } =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function check(path: string, schema: Schema, value: JsonValue, out: string[]): void {
  if (schema.type !== undefined && !typeMatches(schema.type, value)) {
    out.push(`${path}: expected ${JSON.stringify(schema.type)} but was ${JSON.stringify(value)}`);
    return;
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) {
    out.push(`${path}: ${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`);
  }
  if (typeof schema.pattern === "string" && value !== null && typeof value !== "object") {
    if (!new RegExp(schema.pattern).test(String(value))) {
      out.push(`${path}: ${JSON.stringify(value)} does not match ${JSON.stringify(schema.pattern)}`);
    }
  }
  if (isObject(value)) {
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) if (!Object.hasOwn(value, String(key))) out.push(`${path}: missing ${key}`);
    }
    const properties = isObject(schema.properties) ? schema.properties : {};
    for (const [key, member] of Object.entries(value)) {
      if (Object.hasOwn(properties, key)) check(`${path}.${key}`, properties[key] as Schema, member, out);
      else if (isObject(schema.additionalProperties)) check(`${path}.${key}`, schema.additionalProperties, member, out);
    }
  }
  if (Array.isArray(value) && isObject(schema.items)) {
    value.forEach((item, i) => check(`${path}[${i}]`, schema.items as Schema, item, out));
  }
}

function typeMatches(type: JsonValue, value: JsonValue): boolean {
  if (Array.isArray(type)) return type.some((t) => typeMatches(t, value));
  switch (type) {
    case "object":
      return isObject(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "number":
      return typeof value === "number";
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    case "boolean":
      return typeof value === "boolean";
    case "null":
      return value === null;
    default:
      return false;
  }
}

/** The page data schema, `src/main/resources/page-data/schema-1.json`. */
export function pageDataSchema(): Schema {
  return JSON.parse(
    Deno.readTextFileSync(new URL("../../../src/main/resources/page-data/schema-1.json", import.meta.url)),
  );
}
