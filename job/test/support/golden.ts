// The golden-file comparison of io.portfoliolens.testing.GoldenFiles, at the level of bytes: the page data of the writer
// must produce the text of the golden file, not only an equal tree. A golden file is the page data with the keys of
// every object sorted and `run.version` set to "(build)", written with nulls and without HTML escapes, two spaces a
// level, and a line break at the end. The comparison of a run (phase 5c) is `assertGoldenData(name, json(input))`.
import { assertEquals } from "@std/assert";
import { toOut } from "../../src/job/gson.ts";
import type { Out } from "../../src/job/gson.ts";
import { compact, sorted } from "../../src/data/page_data_writer.ts";
import { Num, parseStrict } from "../../src/provider/provider_json.ts";
import { quote } from "../../src/job/gson.ts";

const GOLDEN = new URL("../data/golden/", import.meta.url);

/**
 * `LENS_UPDATE_GOLDEN=1 deno task test <filter>` writes the golden files instead of comparing them, for a change that
 * changes the page data on purpose (such as an additive schema version). Review the diff of the golden files.
 */
export const UPDATE = Deno.env.get("LENS_UPDATE_GOLDEN") === "1";

/** `new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().serializeNulls()` of a tree. */
export function prettyWithNulls(value: Out, indent = ""): string {
  if (value === null) return "null";
  if (typeof value === "string") return quote(value);
  if (typeof value === "boolean" || typeof value === "number" || typeof value === "bigint") return String(value);
  if (value instanceof Num) return value.text;
  const inner = indent + "  ";
  if (value instanceof Map) {
    if (value.size === 0) return "{}";
    return `{\n${
      [...value].map(([name, member]) => `${inner}${quote(name)}: ${prettyWithNulls(member, inner)}`).join(",\n")
    }\n${indent}}`;
  }
  if (value.length === 0) return "[]";
  return `[\n${value.map((item) => inner + prettyWithNulls(item, inner)).join(",\n")}\n${indent}]`;
}

/** The page data of the writer as a golden file holds it (`GoldenFiles.normalized` and `pretty`). */
export function goldenText(data: string): string {
  const tree = sorted(toOut(parseStrict(data)));
  const run = (tree as Map<string, Out>).get("run");
  if (run instanceof Map) run.set("version", "(build)");
  return prettyWithNulls(tree) + "\n";
}

/** The text of the golden file `<name>.json`. */
export function readGolden(name: string): string {
  return Deno.readTextFileSync(new URL(`${name}.json`, GOLDEN));
}

/** Fails, naming the first differing line, unless the page data is byte for byte the golden file `<name>.json`. */
export function assertGoldenData(name: string, data: string): void {
  const actual = goldenText(data);
  if (UPDATE) return Deno.writeTextFileSync(new URL(`${name}.json`, GOLDEN), actual);
  const expected = readGolden(name);
  if (actual === expected) return;
  const a = actual.split("\n");
  const e = expected.split("\n");
  for (let i = 0; i < Math.max(a.length, e.length); i++) {
    if (a[i] !== e[i]) {
      throw new Error(`page data differs from ${name}.json at line ${i + 1}: expected ${e[i]} but was ${a[i]}`);
    }
  }
  assertEquals(actual, expected);
}

/** The fingerprints of `GoldenFiles.assertFingerprint`: the compact text of every part down to three levels, hashed. */
export async function fingerprints(data: string): Promise<Map<string, string>> {
  const tree = sorted(toOut(parseStrict(data)));
  const run = (tree as Map<string, Out>).get("run");
  if (run instanceof Map) run.set("version", "(build)");
  const out = new Map<string, string>();
  const walk = async (path: string, element: Out, depth: number) => {
    if (depth < 3 && element instanceof Map) {
      for (const [key, value] of element) await walk(path === "" ? key : `${path}.${key}`, value, depth + 1);
      return;
    }
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(compact(element)));
    out.set(
      path === "" ? "(root)" : path,
      [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join(""),
    );
  };
  await walk("", tree, 0);
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** Fails unless the fingerprints of the page data are those of the golden file `<name>.fingerprint.json`. */
export async function assertGoldenFingerprint(name: string, data: string): Promise<void> {
  const expected = JSON.parse(Deno.readTextFileSync(new URL(`${name}.fingerprint.json`, GOLDEN))) as Record<
    string,
    string
  >;
  const actual = Object.fromEntries(await fingerprints(data));
  if (UPDATE) {
    return Deno.writeTextFileSync(
      new URL(`${name}.fingerprint.json`, GOLDEN),
      JSON.stringify(actual, null, 2) + "\n",
    );
  }
  assertEquals(actual, expected);
}

/** `GoldenFiles.hash`: the SHA-256 of the UTF-8 text as lower-case hex. */
export async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** `GoldenFiles.assertText`: fails, naming the first differing line, unless the text is the golden file `<name>`. */
export function assertGoldenText(name: string, text: string): void {
  if (UPDATE) return Deno.writeTextFileSync(new URL(name, GOLDEN), text);
  const expected = Deno.readTextFileSync(new URL(name, GOLDEN));
  if (text === expected) return;
  const e = expected.split("\n");
  const a = text.split("\n");
  for (let i = 0; i < Math.max(a.length, e.length); i++) {
    if (a[i] !== e[i]) throw new Error(`${name} differs at line ${i + 1}: expected ${e[i]} but was ${a[i]}`);
  }
  assertEquals(text, expected);
}
