// Checks that every ported module's line coverage (deno coverage, lcov) reaches the Java coverage of the classes
// it ports. The Java coverage is frozen in test/coverage-baseline.json (JaCoCo's line counts per class, written on the
// day the Java code was removed; nothing rewrites it). The mapping from TypeScript file to Java classes is
// test/port.json; a file mapped to no class (generated types) is exempt, a file under src/ that is not mapped fails.

export interface Lines {
  covered: number;
  total: number;
}

const ROOT = new URL("../", import.meta.url);

/** Covered and total lines per file of an lcov report, paths relative to job/. */
export function lcov(text: string, root: string): Record<string, Lines> {
  const out: Record<string, Lines> = {};
  let file = "";
  for (const line of text.split("\n")) {
    if (line.startsWith("SF:")) {
      file = line.substring(3);
      if (file.startsWith("file://")) file = new URL(file).pathname;
      if (file.startsWith(root)) file = file.substring(root.length);
      out[file] = { covered: 0, total: 0 };
    } else if (line.startsWith("LH:")) out[file].covered = Number(line.substring(3));
    else if (line.startsWith("LF:")) out[file].total = Number(line.substring(3));
  }
  return out;
}

const share = (lines: Lines) => lines.total === 0 ? 1 : lines.covered / lines.total;
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

/** The problems found; empty when every ported module reaches its Java baseline. */
export function problems(
  port: Record<string, string[]>,
  baseline: Record<string, Lines>,
  measured: Record<string, Lines>,
  sources: string[],
): string[] {
  const out: string[] = [];
  for (const source of sources) {
    if (!(source in port)) out.push(`${source}: not in test/port.json`);
  }
  for (const [file, classes] of Object.entries(port)) {
    if (classes.length === 0) continue;
    const java = { covered: 0, total: 0 };
    for (const name of classes) {
      const lines = baseline[name];
      if (!lines) {
        out.push(`${file}: no Java baseline for ${name}`);
        continue;
      }
      java.covered += lines.covered;
      java.total += lines.total;
    }
    const ts = measured[file];
    if (!ts) out.push(`${file}: no coverage measured (is it tested?)`);
    else if (share(ts) < share(java)) {
      out.push(`${file}: ${percent(share(ts))} of lines covered, Java ${classes.join(", ")} ${percent(share(java))}`);
    }
  }
  return out;
}

async function sourcesUnder(dir: URL, prefix: string): Promise<string[]> {
  const out: string[] = [];
  for await (const entry of Deno.readDir(dir)) {
    if (entry.isDirectory) out.push(...await sourcesUnder(new URL(`${entry.name}/`, dir), `${prefix}${entry.name}/`));
    else if (entry.name.endsWith(".ts")) out.push(`${prefix}${entry.name}`);
  }
  return out.sort();
}

if (import.meta.main) {
  const read = async (path: string) => JSON.parse(await Deno.readTextFile(new URL(path, ROOT)));
  const found = problems(
    await read("test/port.json"),
    await read("test/coverage-baseline.json"),
    lcov(await Deno.readTextFile(Deno.args[0] ?? "coverage/lcov.info"), new URL(ROOT).pathname),
    await sourcesUnder(new URL("src/", ROOT), "src/"),
  );
  if (found.length > 0) {
    console.error(`coverage below the Java baseline:\n  ${found.join("\n  ")}`);
    Deno.exit(1);
  }
  console.log("coverage: every ported module reaches its Java baseline");
}
