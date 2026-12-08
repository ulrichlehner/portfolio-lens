// Parity between the Java golden page data and the TypeScript job's output.

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const GOLDEN = new URL("../../../src/test/resources/golden/", import.meta.url);

/** Reads a Java golden page data file by name, e.g. "standard". */
export async function loadGolden(name: string): Promise<Json> {
  return JSON.parse(await Deno.readTextFile(new URL(`${name}.json`, GOLDEN)));
}

/** The page data without what differs between builds: the version (like the Java GoldenFiles). */
export function normalized(data: Json): Json {
  const copy = structuredClone(data);
  if (copy && typeof copy === "object" && !Array.isArray(copy)) {
    const run = copy["run"];
    if (run && typeof run === "object" && !Array.isArray(run)) run["version"] = "(build)";
  }
  return copy;
}

/** The paths where `actual` differs from `expected`, at most `limit` of them, in document order. */
export function differences(expected: Json, actual: Json, limit = 12): string[] {
  const out: string[] = [];
  walk("", normalized(expected), normalized(actual), out, limit);
  return out;
}

function walk(path: string, expected: Json, actual: Json, out: string[], limit: number): void {
  if (out.length >= limit) return;
  if (Array.isArray(expected) && Array.isArray(actual)) {
    if (expected.length !== actual.length) {
      out.push(`${path || "/"}: ${expected.length} items expected, ${actual.length} found`);
      return;
    }
    expected.forEach((e, i) => walk(`${path}/${i}`, e, actual[i], out, limit));
    return;
  }
  if (isObject(expected) && isObject(actual)) {
    const keys = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort();
    for (const key of keys) {
      if (!(key in actual)) out.push(`${path}/${key}: missing`);
      else if (!(key in expected)) out.push(`${path}/${key}: unexpected`);
      else walk(`${path}/${key}`, expected[key], actual[key], out, limit);
      if (out.length >= limit) return;
    }
    return;
  }
  if (!same(expected, actual)) {
    out.push(`${path || "/"}: expected ${JSON.stringify(expected)}, found ${JSON.stringify(actual)}`);
  }
}

function isObject(value: Json): value is { [key: string]: Json } {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Numbers compare by value, so 1.50 written by Java equals 1.5. */
function same(a: Json, b: Json): boolean {
  return a === b || (typeof a === "number" && typeof b === "number" && Object.is(a, b));
}

/** Fails with the first differing paths when the TypeScript output is not the Java golden file. */
export async function assertParity(name: string, actual: Json): Promise<void> {
  const found = differences(await loadGolden(name), actual);
  if (found.length > 0) {
    throw new Error(`page data differs from golden ${name}.json:\n  ${found.join("\n  ")}`);
  }
}
