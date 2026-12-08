// Port of DependencyRulesTest: keeps the port free of Portfolio Performance, Eclipse and Apache HttpClient code, and the
// calculation core free of anything but its own modules and the decimal library (AGENTS.md, Rule 2; design D1).
//
// The Java rule allows `java.*`, `javax.crypto`, Gson and the project. The counterpart allows the project's own modules
// (relative imports), the built-ins of the runtime that stand for the JDK (`node:` modules; `Deno.*` is no import) and the
// one library, `decimal.js` (the port of `BigDecimal`; Gson's JSON is the runtime's own `JSON` and `job/gson.ts`).
import { assertEquals } from "@std/assert";

const SRC = new URL("../../src/", import.meta.url);
const SPECIFIER = /(?:^(?:import|export)\b[^;"]*?\bfrom\s+|^import\s+|\bimport\(\s*)"([^"]+)"/gm;

async function sources(dir: URL): Promise<URL[]> {
  const out: URL[] = [];
  for await (const entry of Deno.readDir(dir)) {
    if (entry.isDirectory) out.push(...await sources(new URL(`${entry.name}/`, dir)));
    else if (entry.name.endsWith(".ts")) out.push(new URL(entry.name, dir));
  }
  return out;
}

/** The imports of the files below `root` that `allowed` does not accept, as "file: specifier". */
async function violations(root: URL, allowed: RegExp): Promise<string[]> {
  const result: string[] = [];
  for (const file of await sources(root)) {
    const text = Deno.readTextFileSync(file);
    for (const match of text.matchAll(SPECIFIER)) {
      if (!allowed.test(match[1])) result.push(`${file.pathname.substring(root.pathname.length)}: ${match[1]}`);
    }
  }
  return result.sort();
}

Deno.test("DependencyRulesTest.testCoreUsesOnlyJdkGsonAndLens", async () => {
  // the core: its own modules, the decimal library and the built-ins of the runtime (`java.*`)
  assertEquals(await violations(new URL("core/", SRC), /^(\.\.?\/|decimal\.js$|node:)/), []);
});

Deno.test("DependencyRulesTest.testNoPortfolioPerformanceEclipseOrApacheCode", async () => {
  // everything: the project's own modules, the decimal library and the built-ins of the runtime
  assertEquals(await violations(SRC, /^(\.\.?\/|decimal\.js$|node:(path|crypto|fs)$)/), []);
});
