// Tests of `Main` beyond the Java tests that go through it (`LensRunTest`, `PerformanceRunTest`): the usage and the
// refusals of the command line, a properties file, an unexpected failure, a REST API of another major version, the log
// lines of the command, and the command on the real environment.
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { join } from "node:path";
import * as ExitStatus from "../../src/job/exit_status.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { logger } from "../../src/job/logger.ts";
import {
  configureLogging,
  formatLine,
  installConsoleHandler,
  isoOffset,
  main,
  realEnvironment,
  run,
} from "../../src/main.ts";
import { FakePpServer } from "../support/fake_pp_server.ts";
import { environment, LogCapture } from "../support/run_support.ts";
import { SyntheticProviders } from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";

async function command(args: string[], env: Record<string, string>, home: string, http = new SyntheticProviders().get) {
  let text = "";
  const status = await run(
    args,
    new Map(Object.entries(env)),
    home,
    { print: (t) => text += t },
    environment(http, "2026-07-20T08:00:00Z"),
  );
  return { status, text };
}

Deno.test("main: without a command, or for help, the usage is printed", async () => {
  using temp = new TempFolder();
  const none = await command([], {}, temp.root);
  assertEquals(none.status, ExitStatus.CONFIG);
  assertStringIncludes(none.text, "Usage: lens <command>");
  for (const word of ["--help", "-h", "help"]) {
    const help = await command([word], {}, temp.root);
    assertEquals(help.status, ExitStatus.OK);
    assertStringIncludes(help.text, "check   validate the configuration");
  }
});

Deno.test("main: an unknown command or argument is refused, the usage in the log", async () => {
  using temp = new TempFolder();
  using log = new LogCapture(true);
  assertEquals((await command(["frobnicate"], {}, temp.root)).status, ExitStatus.CONFIG);
  assert(log.lines().some((l) => l.startsWith("SEVERE unknown command frobnicate")));
  assertEquals((await command(["run", "--config"], {}, temp.root)).status, ExitStatus.CONFIG);
  assert(log.lines().some((l) => l.includes("unknown argument; secrets are never accepted as arguments")));
});

Deno.test("main: a properties file given with --config is read, the environment wins", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  const file = join(temp.root, "lens.properties");
  Deno.writeTextFileSync(
    file,
    `${LensConfig.PP_URL}=http://127.0.0.1:1\n${LensConfig.PP_TOKEN}=${TOKEN}\n${LensConfig.BENCHMARK}=none\n`,
  );
  // the properties name an address that nobody listens on; the environment moves it to the fake server
  const { status, text } = await command(["check", "--config", file], { [LensConfig.PP_URL]: pp.baseUrl() }, temp.root);
  assertEquals(status, ExitStatus.OK);
  assertStringIncludes(text, "check passed");
  assertStringIncludes(text, "Tax rate: inferred from the bookings");
  const set = await command(["check", "--config", file], {
    [LensConfig.PP_URL]: pp.baseUrl(),
    [LensConfig.TAX_RATE]: "26.375",
  }, temp.root);
  assertStringIncludes(set.text, `Tax rate: set with ${LensConfig.TAX_RATE}`);
});

Deno.test("main: a REST API of another major version fails the check with status 69", async () => {
  using temp = new TempFolder();
  using log = new LogCapture(true);
  await using pp = new FakePpServer(TOKEN).serveStandard();
  pp.answer("/v1/version", 200, '{"apiVersion": "2.0.0"}');
  const env = { [LensConfig.PP_URL]: pp.baseUrl(), [LensConfig.PP_TOKEN]: TOKEN, [LensConfig.BENCHMARK]: "none" };
  const { status, text } = await command(["check"], env, temp.root);
  assertEquals(status, ExitStatus.UNAVAILABLE);
  assertStringIncludes(text, "Portfolio Performance REST API: 2.0.0\n");
  assert(log.lines().some((l) => l.includes("needs REST API 1.x")));
});

Deno.test("main: a failure that is no Failure is reported as an unexpected error with status 70, without its text", async () => {
  using temp = new TempFolder();
  using log = new LogCapture(true);
  await using pp = new FakePpServer(TOKEN).serveStandard();
  const env = {
    [LensConfig.PP_URL]: pp.baseUrl(),
    [LensConfig.PP_TOKEN]: TOKEN,
    [LensConfig.BENCHMARK]: "none",
    [LensConfig.CACHE_DIR]: join(temp.root, "cache"),
    [LensConfig.OUTPUT_DIR]: join(temp.root, "out"),
  };
  // a clock that fails with a bug of its own: not an IoError, not a PP failure, not a Failure of the run
  const broken = {
    ...environment(new SyntheticProviders().get, "2026-07-20T08:00:00Z"),
    clock: () => {
      throw new RangeError("synthetic-secret-detail");
    },
  };
  const status = await run(["run"], new Map(Object.entries(env)), temp.root, { print: () => {} }, broken);
  assertEquals(status, ExitStatus.SOFTWARE);
  assert(log.lines().some((l) => l === "SEVERE unexpected error: RangeError"), String(log.lines()));
  assertFalse(log.lines().some((l) => l.includes("synthetic-secret-detail")));
});

Deno.test("main: the time carries the offset of the zone, a whole second has no fraction", () => {
  const offset = -new Date(2026, 6, 20, 10, 0, 0).getTimezoneOffset();
  const zone = offset === 0
    ? "Z"
    : `${offset < 0 ? "-" : "+"}${String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0")}:${
      String(Math.abs(offset) % 60).padStart(2, "0")
    }`;
  assertEquals(isoOffset(new Date(2026, 6, 20, 10, 0, 0)), `2026-07-20T10:00:00${zone}`);
  assertEquals(isoOffset(new Date(2026, 6, 20, 10, 0, 0, 120)), `2026-07-20T10:00:00.12${zone}`);
  assertEquals(isoOffset(new Date(2026, 6, 20, 10, 0, 0, 5)), `2026-07-20T10:00:00.005${zone}`);
  assertEquals(formatLine(new Date(2026, 6, 20, 10, 0, 0), "INFO", "hello"), `2026-07-20T10:00:00${zone} INFO hello\n`);
});

Deno.test("main: the console handler writes INFO and above, and FINE only where the level asks for it", () => {
  const lines: string[] = [];
  installConsoleHandler((text) => lines.push(text));
  try {
    configureLogging(null);
    logger.fine("hidden");
    logger.info("shown");
    logger.warning("warned");
    configureLogging("FINE");
    logger.fine("detail");
    assertEquals(lines.map((l) => l.replace(/^\S+ /, "")), ["INFO shown\n", "WARNING warned\n", "FINE detail\n"]);
  } finally {
    configureLogging(null);
  }
});

Deno.test("main: the command on the real environment reads only the names the configuration knows", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  const names = {
    [LensConfig.PP_URL]: pp.baseUrl(),
    [LensConfig.PP_TOKEN]: TOKEN,
    [LensConfig.BENCHMARK]: "none",
    [LensConfig.CACHE_DIR]: join(temp.root, "cache"),
    [LensConfig.OUTPUT_DIR]: join(temp.root, "out"),
    LENS_LOG_LEVEL: "SEVERE",
    LENS_UNKNOWN_SETTING: "ignored",
  };
  for (const [name, value] of Object.entries(names)) Deno.env.set(name, value);
  try {
    const read = realEnvironment();
    assertEquals(read.get(LensConfig.PP_URL), pp.baseUrl());
    assertFalse(read.has("LENS_UNKNOWN_SETTING"));
    assertEquals(await main(["check"]), ExitStatus.OK);
    assertEquals(await main(["run"]), ExitStatus.OK);
    assert(Deno.statSync(join(temp.root, "out", "status.json")).isFile);
  } finally {
    for (const name of Object.keys(names)) Deno.env.delete(name);
    configureLogging(null);
  }
});
