// Compiles the job into one executable (change port-job-to-typescript, task 23.1):
//   deno task compile --target <triple> --version <version> --output <path>
// The executable has the permissions of `deno task lens` and no prompt, the new page (`web/build/index.html`)
// inside it, and `VERSION` set to the version. `src/version.ts` is put back afterwards, so the tree stays clean.

const JOB = new URL("../", import.meta.url);
const VERSION_FILE = new URL("src/version.ts", JOB);
const PAGE = new URL("../web/build/index.html", JOB);
const DEFAULT_VERSION_LINE = 'export const VERSION = "dev";';

/** The permissions of `deno task lens` (deno.json). */
export const PERMISSIONS = [
  "--allow-env=LENS_*,HOME,USERPROFILE,XDG_CACHE_HOME",
  "--allow-net",
  "--allow-read",
  "--allow-write",
  "--no-prompt",
];

export interface Options {
  target: string;
  version: string;
  output: string;
}

/** The options of the command line; throws a RangeError naming what is missing or wrong. */
export function parse(args: string[]): Options {
  const values = new Map<string, string>();
  for (let i = 0; i < args.length; i += 2) {
    const name = args[i];
    if (!["--target", "--version", "--output"].includes(name) || i + 1 >= args.length) {
      throw new RangeError(`Unexpected argument: ${name}`);
    }
    values.set(name.substring(2), args[i + 1]);
  }
  for (const name of ["target", "version", "output"]) {
    if (!values.get(name)) throw new RangeError(`Missing --${name}`);
  }
  const version = values.get("version")!;
  if (!/^[0-9A-Za-z][0-9A-Za-z.+-]*$/.test(version)) throw new RangeError(`Not a version: ${version}`);
  return { target: values.get("target")!, version, output: values.get("output")! };
}

/** The source of `version.ts` with the version of the release. */
export function withVersion(source: string, version: string): string {
  if (!source.includes(DEFAULT_VERSION_LINE)) throw new Error("version.ts has no default VERSION line");
  return source.replace(DEFAULT_VERSION_LINE, `export const VERSION = ${JSON.stringify(version)};`);
}

async function compile(options: Options): Promise<void> {
  try {
    await Deno.stat(PAGE);
  } catch {
    throw new Error("web/build/index.html is missing: run `npm run build --prefix web` first");
  }
  const original = await Deno.readTextFile(VERSION_FILE);
  await Deno.writeTextFile(VERSION_FILE, withVersion(original, options.version));
  try {
    const command = new Deno.Command(Deno.execPath(), {
      args: [
        "compile",
        ...PERMISSIONS,
        "--target",
        options.target,
        "--include",
        "../web/build/index.html",
        "--output",
        options.output,
        "src/main.ts",
      ],
      cwd: JOB,
      stdout: "inherit",
      stderr: "inherit",
    });
    const { code } = await command.output();
    if (code !== 0) throw new Error(`deno compile failed with exit status ${code}`);
  } finally {
    await Deno.writeTextFile(VERSION_FILE, original);
  }
}

if (import.meta.main) {
  try {
    await compile(parse(Deno.args));
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    Deno.exit(1);
  }
}
