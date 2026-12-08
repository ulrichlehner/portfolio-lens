// Port of FixturePrivacyTest: test data stays synthetic (AGENTS.md, Rule 1): every ISIN-shaped string in the test sources
// and fixtures is either a well-known public instrument or an obviously invented code. The scan covers the sources of the
// job and its tests, and the Java sources and fixtures that the tests share (`src/test`, `src/main`).
import { assertEquals } from "@std/assert";

/** Widely published instruments, used only as identifiers with invented amounts. */
const PUBLIC_ISINS = new Set([
  "IE00B4L5Y983", // iShares Core MSCI World UCITS ETF
  "IE00BK5BQT80", // Vanguard FTSE All-World UCITS ETF (Acc)
  "US0378331005", // Apple Inc.
  "DE0007164600", // SAP SE
  "US5949181045", // Microsoft Corp.
  "US67066G1040", // NVIDIA Corp.
  "DE000A0S9GB0", // Xetra-Gold
  "IE00B579F325", // Invesco Physical Gold ETC
]);

const ISIN = /\b[A-Z]{2}[A-Z0-9]{9}[0-9]\b/g;
const INVENTED = /^(?:[A-Z]{2}0{5,}[0-9]+|SYNTHETIC[0-9]+)$/;
const ROOTS = ["../../../src/test/", "../../../src/main/", "../../src/", "../../test/"];
const SKIPPED = new Set(["node_modules", "coverage", ".git"]);

function* files(dir: URL): Generator<URL> {
  for (const entry of Deno.readDirSync(dir)) {
    if (SKIPPED.has(entry.name)) continue;
    if (entry.isDirectory) yield* files(new URL(`${entry.name}/`, dir));
    else if (entry.isFile) yield new URL(entry.name, dir);
  }
}

Deno.test("FixturePrivacyTest.testOnlyPublicOrInventedIsins", () => {
  const found = new Set<string>();
  for (const root of ROOTS) {
    const base = new URL(root, import.meta.url);
    for (const file of files(base)) {
      let text: string;
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(Deno.readFileSync(file));
      } catch {
        continue; // a binary file holds no text
      }
      for (const match of text.matchAll(ISIN)) {
        if (!PUBLIC_ISINS.has(match[0]) && !INVENTED.test(match[0])) {
          found.add(`${file.pathname.substring(base.pathname.length)}: ${match[0]}`);
        }
      }
    }
  }
  assertEquals([...found].sort(), []);
});
