// Checks test/MAP.md, the frozen record of the Java tests that the TypeScript tests port (change port-job-to-typescript).
// The Java code is gone; MAP.md lists every Java test method and the file of the TypeScript test that ports it, named
// "<JavaTestClass>.<method>". The check fails when a listed test has no counterpart of that name in the file given, and
// when a test without one is not one of the two generators of the Java vectors.

const TS_TESTS = new URL("../test/", import.meta.url);
const MAP = new URL("../test/MAP.md", import.meta.url);

/** Java tests that have no counterpart: they regenerate the Java vectors and need the Java code. */
export const GENERATORS = new Set([
  "JavaVectorsTest.textVectorsAreCurrent",
  "JavaVectorsTest.pageVectorsAreCurrent",
]);

export interface Row {
  /** "<JavaTestClass>.<method>" */
  name: string;
  /** The file of the TypeScript test, relative to job/, or null for a generator. */
  file: string | null;
}

/** The rows of MAP.md: a section per Java class ("## io.x.FooTest"), a table row per method. */
export function rows(map: string): Row[] {
  const out: Row[] = [];
  let cls = "";
  for (const line of map.split("\n")) {
    const heading = /^## (?:[\w]+\.)*(\w+)$/.exec(line);
    if (heading) cls = heading[1];
    const row = /^\| (\w+) \| (.+) \|$/.exec(line);
    if (row && cls && row[1] !== "Java") {
      out.push({ name: `${cls}.${row[1]}`, file: row[2].startsWith("test/") ? row[2] : null });
    }
  }
  return out;
}

/** Ported test names ("Class.method") in a test file. */
export function tsTests(source: string): string[] {
  return [...source.matchAll(/Deno\.test\(\s*"([A-Z]\w*Test\.\w+)"/g)].map((m) => m[1]);
}

/** The problems found: tests of the map without a counterpart, and counterparts that moved. */
export function problems(listed: Row[], ported: Map<string, string[]>): string[] {
  const out: string[] = [];
  for (const { name, file } of listed) {
    if (file === null) {
      if (!GENERATORS.has(name)) out.push(`${name}: no TypeScript test and not a generator`);
    } else if (!(ported.get(file) ?? []).includes(name)) {
      out.push(`${name}: not found in ${file}`);
    }
  }
  return out;
}

async function portedTests(dir: URL, prefix: string, into = new Map<string, string[]>()) {
  for await (const entry of Deno.readDir(dir)) {
    if (entry.isDirectory) await portedTests(new URL(`${entry.name}/`, dir), `${prefix}${entry.name}/`, into);
    else if (entry.name.endsWith("_test.ts")) {
      into.set(`${prefix}${entry.name}`, tsTests(await Deno.readTextFile(new URL(entry.name, dir))));
    }
  }
  return into;
}

if (import.meta.main) {
  const listed = rows(await Deno.readTextFile(MAP));
  const found = problems(listed, await portedTests(TS_TESTS, "test/"));
  if (found.length > 0) {
    console.error(`test/MAP.md: ${found.length} Java tests without their TypeScript test:\n  ${found.join("\n  ")}`);
    Deno.exit(1);
  }
  const ported = listed.filter((row) => row.file !== null).length;
  console.log(`test map: ${ported} of ${listed.length} Java tests ported, the rest are the two vector generators`);
}
