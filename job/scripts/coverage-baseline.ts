// Writes the Java line coverage per class (from JaCoCo's target/site/jacoco/jacoco.csv, written by the Maven
// test phase) to test/coverage-baseline.json: the bar each ported TypeScript module must reach.

const CSV = new URL("../../target/site/jacoco/jacoco.csv", import.meta.url);
const OUTPUT = new URL("../test/coverage-baseline.json", import.meta.url);

export interface Lines {
  covered: number;
  total: number;
}

/** Line coverage per top-level class; nested classes count toward their outer class. */
export function baseline(csv: string): Record<string, Lines> {
  const [header, ...rows] = csv.trim().split("\n");
  const column = Object.fromEntries(header.split(",").map((name, i) => [name, i]));
  const out: Record<string, Lines> = {};
  for (const row of rows) {
    const cells = row.split(",");
    const name = `${cells[column.PACKAGE]}.${cells[column.CLASS].split(".")[0]}`;
    const missed = Number(cells[column.LINE_MISSED]);
    const covered = Number(cells[column.LINE_COVERED]);
    const entry = out[name] ??= { covered: 0, total: 0 };
    entry.covered += covered;
    entry.total += missed + covered;
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

if (import.meta.main) {
  await Deno.writeTextFile(OUTPUT, JSON.stringify(baseline(await Deno.readTextFile(CSV)), null, 2) + "\n");
  console.log("wrote test/coverage-baseline.json");
}
