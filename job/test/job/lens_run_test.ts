// Port of LensRunTest: whole runs against the fake PP server and synthetic provider answers (lens-job spec).
//
// Moved to phase 6 (the classic page, `page/`): the assertions on the markup of the classic page `lens-classic.html`
// (the signal badge, the banner element and its position, the budget element, `EUR 23,440.00`). Each is marked below and
// replaced by the same fact in `lens-data.json` or `index.html` where the data holds it. The new page `index.html` is the
// page here (`page()`): the template with the page data embedded, so the page text holds the names and no secret.
import { assert, assertEquals, assertFalse, assertGreater, assertThrows } from "@std/assert";
import { join } from "node:path";
import { instantText } from "../../src/core/dates.ts";
import * as ExitStatus from "../../src/job/exit_status.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { Failure, LensRun } from "../../src/job/lens_run.ts";
import { StatusFile } from "../../src/job/status_file.ts";
import { run as mainRun } from "../../src/main.ts";
import * as PageDataWriter from "../../src/data/page_data_writer.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { readFixture } from "../support/fixtures.ts";
import { environment, LogCapture, plusHours, plusMinutes, settingsOf } from "../support/run_support.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";
import { SyntheticProviders } from "../support/synthetic_providers.ts";

const TOKEN = "synthetic-pp-token";
const KEY = "synthetic-provider-key";

class Fixture implements AsyncDisposable {
  readonly temp = new TempFolder();
  readonly pp = new FakePpServer(TOKEN).serveStandard();
  readonly http = new SyntheticProviders();
  readonly log = new LogCapture(true);
  now = "2026-07-20T08:00:00Z";
  #ppClosed = false;

  env(key: boolean, confirmed: boolean): Record<string, string> {
    const env: Record<string, string> = {
      [LensConfig.PP_URL]: this.pp.baseUrl(),
      [LensConfig.PP_TOKEN]: TOKEN,
      [LensConfig.CACHE_DIR]: join(this.temp.root, "cache"),
      [LensConfig.OUTPUT_DIR]: join(this.temp.root, "out"),
    };
    if (key) env[LensConfig.EULERPOOL_API_KEY] = KEY;
    if (confirmed) env[LensConfig.LOCAL_STORAGE_CONFIRMED] = "true";
    env[LensConfig.BENCHMARK] = LensConfig.NO_BENCHMARK;
    return env;
  }

  /** `new LensRun(settings, new Environment(http, Clock.fixed(now, Europe/Berlin), () -> {}))`. */
  run(env: Record<string, string>): LensRun {
    return new LensRun(settingsOf(env, this.temp.root), environment(this.http.get, this.now, "Europe/Berlin"));
  }

  /** The page the run writes: `index.html`, the template with the page data embedded. */
  page(): string {
    return Deno.readTextFileSync(join(this.temp.root, "out", "index.html"));
  }

  data(): string {
    return Deno.readTextFileSync(join(this.temp.root, "out", PageDataWriter.FILE));
  }

  status(): StatusFile {
    return StatusFile.read(join(this.temp.root, "out"));
  }

  lines(): string[] {
    return this.log.lines();
  }

  /** `Main.run(args, env, temp, out, new Environment(http, Clock.fixed(now, UTC)))`; returns the status and the output. */
  async main(env: Record<string, string>, ...args: string[]): Promise<{ status: number; text: string }> {
    let text = "";
    const status = await mainRun(
      args,
      new Map(Object.entries(env)),
      this.temp.root,
      { print: (t) => text += t },
      environment(this.http.get, this.now, "Z"),
    );
    return { status, text };
  }

  async closePp(): Promise<void> {
    if (this.#ppClosed) return;
    this.#ppClosed = true;
    await this.pp[Symbol.asyncDispose]();
  }

  async [Symbol.asyncDispose](): Promise<void> {
    this.log[Symbol.dispose]();
    await this.closePp();
    await this.http.settled();
    this.temp[Symbol.dispose]();
  }
}

Deno.test("LensRunTest.testFullRunWritesPageWithGetOnlyAndNoSecretsOrAmountsInLogs", async () => {
  await using f = new Fixture();
  assertEquals(await f.run(f.env(true, true)).run(), "WRITTEN");

  const page = f.page();
  assert(page.includes("<title>Portfolio Lens</title>"));
  // moved to phase 6: the Signals tab has a badge exactly when signals fired (markup of the classic page)
  const requests = f.http.requests().map((r) => r.url.pathname + "?" + r.url.search.substring(1));
  assert(page.includes("Apple"), `decomposed constituent shown: ${f.lines()} ${requests}`);
  assert(page.includes("Microsoft"));
  assertFalse(page.includes(TOKEN));
  assertFalse(page.includes(KEY));
  assertFalse(page.includes(f.temp.root));
  assertEquals(f.status().get("result"), "written");
  assertEquals(f.status().get("providerData"), "enabled");

  for (const request of f.pp.requests()) {
    assertEquals(request.method, "GET");
    assertFalse(request.headers.has("Origin"));
  }
  assertFalse(f.http.requests().length === 0);
  for (const request of f.http.requests()) {
    const text = request.url.toString();
    assertFalse(text.includes("Synthetic"), text);
    assertFalse(text.includes("12000"), text);
  }
  for (const line of f.lines()) {
    assertFalse(line.includes(TOKEN) || line.includes(KEY), line);
    assertFalse(line.includes("Synthetic World") || line.includes("12000") || line.includes("1840"), line);
  }
  assert(f.lines().some((l) => l.includes("wrote index.html")), String(f.lines()));
  const state = Deno.readTextFileSync(join(f.temp.root, "cache/state.json"));
  assertFalse(state.includes(KEY) || state.includes("12000") || state.includes("Synthetic"), state);
});

Deno.test("LensRunTest.testNothingChangedSkipsWithoutProviderRequests", async () => {
  await using f = new Fixture();
  await f.run(f.env(true, true)).run();
  const before = f.page();
  const requests = f.http.requests().length;
  f.now = plusMinutes(f.now, 5);

  assertEquals(await f.run(f.env(true, true)).run(), "SKIPPED");
  assertEquals(f.http.requests().length, requests);
  assertEquals(f.page(), before);
  assertEquals(f.status().get("lastCheckedAt"), f.now);
  assertEquals(f.status().get("result"), "skipped");
});

Deno.test("LensRunTest.testPriceChangeRecalculatesWithoutProviderRequests", async () => {
  await using f = new Fixture();
  await f.run(f.env(true, true)).run();
  const requests = f.http.requests().length;
  const before = f.data();
  f.now = plusMinutes(f.now, 10);
  f.pp.answer(
    `/v1/files/${FILE_ID}/holdings`,
    200,
    readFixture("pp/holdings.json").replace('"value": 12000.00', '"value": 12600.00'),
  );

  assertEquals(await f.run(f.env(true, true)).run(), "WRITTEN");
  assertEquals(f.http.requests().length, requests, "compositions within their cadence are not requested");
  // moved to phase 6: the classic page shows `EUR 23,440.00`; here the page data holds the recalculated value
  assert(f.data() !== before, "page data recalculated with the new securities value");
  assert(f.data().includes("12600"), "the new securities value is in the page data");
});

Deno.test("LensRunTest.testUnconfirmedKeyMakesNoRequestsDeletesProviderDataAndWarns", async () => {
  await using f = new Fixture();
  await f.run(f.env(true, true)).run();
  assert([...Deno.readDirSync(join(f.temp.root, "cache/compositions"))].length > 0);
  const requests = f.http.requests().length;
  f.log.clear();

  assertEquals(await f.run(f.env(true, false)).run(), "WRITTEN");
  assertEquals(f.http.requests().length, requests);
  assertEquals([...Deno.readDirSync(join(f.temp.root, "cache/compositions"))].length, 0, "provider data deleted");
  const page = f.page();
  // moved to phase 6: the banner of the classic page (`data-kind="UNCONFIRMED"`, the hint with the setting and the
  // banner above the summary); the page data names the state, the status file the setting that confirms
  assert(page.includes("UNCONFIRMED"));
  assert(f.status().get("warning")!.includes("LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true"));
  assertFalse(page.includes(">Apple<"), "no provider-derived exposure");
  assertFalse(page.includes("Apple"), "no provider-derived exposure in the page data");
  assertEquals(f.status().get("providerData"), "unconfirmed");
  assert(
    f.lines().some((l) => l.startsWith("WARNING") && l.includes("LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true")),
  );

  // the warning repeats on a skipped run
  f.log.clear();
  f.now = plusMinutes(f.now, 5);
  assertEquals(await f.run(f.env(true, false)).run(), "SKIPPED");
  assert(f.lines().some((l) => l.startsWith("WARNING") && l.includes("is not true")));
  assertEquals(f.status().get("providerData"), "unconfirmed");
});

Deno.test("LensRunTest.testWithoutKeyNoRequestsAndNoKeyBanner", async () => {
  await using f = new Fixture();
  assertEquals(await f.run(f.env(false, false)).run(), "WRITTEN");
  assertEquals(f.http.requests().length, 0);
  // moved to phase 6: `data-kind="NO_KEY"` of the classic page's banner; the page data names the state
  assert(f.page().includes("NO_KEY"));
  assertEquals(f.status().get("providerData"), "no-key");
});

Deno.test("LensRunTest.testOverlappingRunIsLocked", async () => {
  await using f = new Fixture();
  Deno.mkdirSync(join(f.temp.root, "cache"), { recursive: true });
  using file = Deno.openSync(join(f.temp.root, "cache/lens.lock"), { create: true, write: true });
  assert(file.tryLockSync(true));
  try {
    assertEquals(await f.run(f.env(true, true)).run(), "LOCKED");
  } finally {
    file.unlockSync();
  }
  assertEquals(f.pp.requests().length, 0, "a locked run does not read PP");
});

Deno.test("LensRunTest.testLostStateStartsEmpty", async () => {
  await using f = new Fixture();
  Deno.mkdirSync(join(f.temp.root, "cache"), { recursive: true });
  Deno.writeTextFileSync(join(f.temp.root, "cache/state.json"), "{ not json");
  assertEquals(await f.run(f.env(true, true)).run(), "WRITTEN");
  assert(f.lines().some((l) => l.includes("state file was unreadable")));
});

Deno.test("LensRunTest.testUnreachablePpKeepsPageAndRecordsFailure", async () => {
  await using f = new Fixture();
  await f.run(f.env(true, true)).run();
  const before = f.page();
  const dataBefore = f.data();
  await f.closePp();
  f.now = plusHours(f.now, 1);
  const failure = await assertRejectsFailure(() => f.run(f.env(true, true)).run());
  assertEquals(failure.exitStatus, ExitStatus.UNAVAILABLE);
  assertEquals(f.page(), before);
  // the page data stays with the page (change add-page-data-contract, scenario "Failed run")
  assertEquals(f.data(), dataBefore);
  assertEquals(f.status().get("result"), "failed");
  assert(f.status().get("lastSuccessAt") != null);
  assert(f.status().get("lastFailureAt") != null);
});

Deno.test("LensRunTest.testExhaustedBudgetLeavesLookupsPendingAcrossRuns", async () => {
  await using f = new Fixture();
  const env = f.env(true, true);
  env[LensConfig.REQUEST_BUDGET] = "0";
  assertEquals(await f.run(env).run(), "WRITTEN");
  assertEquals(f.http.requests().length, 0);
  assertGreater(Number(f.status().get("pendingLookups")), 0);
  const json = JSON.parse(Deno.readTextFileSync(join(f.temp.root, "out/status.json"))).budget;
  assertEquals(json.exhausted, true);
  assertEquals(json.capacityUnits, 0);
  // moved to phase 6: `id="budget"` and the sentence of the classic page; the new page reads the budget from the page data
  assert(f.data().includes('"budget"'));
  // pending work is due again on the next run, which still cannot request anything
  f.now = plusMinutes(f.now, 5);
  assertEquals(await f.run(env).run(), "WRITTEN");
  assertEquals(f.http.requests().length, 0);
});

Deno.test("LensRunTest.testRunTimeLimitLeavesTheRestPending", async () => {
  await using f = new Fixture();
  const env = f.env(true, true);
  env[LensConfig.RUN_TIMEOUT] = "PT0.3S";
  f.http.delay(400);
  assertEquals(await f.run(env).run(), "WRITTEN");
  assertGreater(Number(f.status().get("pendingLookups")), 0);
  assert(f.lines().some((l) => l.includes("run time limit reached")));
});

Deno.test("LensRunTest.testUnwritableOutputDirectory", async () => {
  await using f = new Fixture();
  const env = f.env(false, false);
  const file = join(f.temp.root, "a-file");
  Deno.writeTextFileSync(file, "x");
  env[LensConfig.OUTPUT_DIR] = join(file, "out");
  const failure = await assertRejectsFailure(() => f.run(env).run());
  assertEquals(failure.exitStatus, ExitStatus.CANT_CREATE);
  assert(failure.message.includes(LensConfig.OUTPUT_DIR), failure.message);
});

Deno.test("LensRunTest.testCheckFailsForKeyWithoutConfirmation", async () => {
  await using f = new Fixture();
  assertEquals((await f.main(f.env(true, false), "check")).status, ExitStatus.CONFIG);
  assert(f.lines().some((l) => l.includes("LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true")));
  assertEquals(f.http.requests().length, 0, "check makes no provider requests");
  assertFalse(exists(join(f.temp.root, "out/index.html")));
});

Deno.test("LensRunTest.testCheckPassesAndNamesFileAndVersion", async () => {
  await using f = new Fixture();
  const { status, text } = await f.main(f.env(true, true), "check");
  assertEquals(status, ExitStatus.OK);
  assert(text.includes("REST API: 1.2.0"), text);
  assert(text.includes("(alias main)"), text);
  assert(text.includes("check passed"), text);
  assertFalse(text.includes(KEY) || text.includes(TOKEN), text);
});

Deno.test("LensRunTest.testCheckWithMissingTokenAndSecretArgument", async () => {
  await using f = new Fixture();
  const env = f.env(false, false);
  delete env[LensConfig.PP_TOKEN];
  assertEquals((await f.main(env, "check")).status, ExitStatus.CONFIG);
  assert(f.lines().some((l) => l.includes(LensConfig.PP_TOKEN)));
  assertEquals((await f.main(f.env(false, false), "run", "--token", TOKEN)).status, ExitStatus.CONFIG);
});

Deno.test("LensRunTest.testConfiguredFileNotOpenExitsWithTempfail", async () => {
  await using f = new Fixture();
  const env = f.env(false, false);
  env[LensConfig.PP_FILE] = "not-open";
  assertEquals((await f.main(env, "check")).status, ExitStatus.TEMPFAIL);
  assertEquals((await f.main(env, "run")).status, ExitStatus.TEMPFAIL);
  // the failure is recorded as before; the host decides to wait
  assertEquals(f.status().get("result"), "failed");
});

Deno.test("LensRunTest.testNoFileOpenExitsWithTempfail", async () => {
  await using f = new Fixture();
  f.pp.serve("/v1/files", "pp/files-none.json");
  assertEquals((await f.main(f.env(false, false), "check")).status, ExitStatus.TEMPFAIL);
  assertEquals((await f.main(f.env(false, false), "run")).status, ExitStatus.TEMPFAIL);
});

Deno.test("LensRunTest.testFileClosedDuringTheRunExitsWithTempfail", async () => {
  await using f = new Fixture();
  f.pp.answer(`/v1/files/${FILE_ID}/holdings`, 409, readFixture("pp/problem-409-file-not-open.json"));
  f.pp.answer("/v1/files/main/holdings", 409, readFixture("pp/problem-409-file-not-open.json"));
  const failure = await assertRejectsFailure(() => f.run(f.env(false, false)).run());
  assertEquals(failure.exitStatus, ExitStatus.TEMPFAIL);
});

Deno.test("LensRunTest.testRejectedTokenAndSeveralFilesKeepStatus69", async () => {
  await using f = new Fixture();
  const env = f.env(false, false);
  env[LensConfig.PP_TOKEN] = "wrong-synthetic-token";
  assertEquals((await f.main(env, "check")).status, ExitStatus.UNAVAILABLE);
  assertEquals((await f.main(env, "run")).status, ExitStatus.UNAVAILABLE);
  f.pp.serve("/v1/files", "pp/files-two.json");
  assertEquals((await f.main(f.env(false, false), "check")).status, ExitStatus.UNAVAILABLE);
});

Deno.test("LensRunTest.testMainRunExitStatus", async () => {
  await using f = new Fixture();
  assertEquals((await f.main(f.env(true, true), "run")).status, ExitStatus.OK);
  assert(exists(join(f.temp.root, "out/index.html")));
  assert(exists(join(f.temp.root, "out/status.json")));
});

/** `assertThrows(LensRun.Failure.class, ...)` of a promise: the failure it rejects with. */
async function assertRejectsFailure(run: () => Promise<unknown>): Promise<Failure> {
  try {
    await run();
  } catch (e) {
    if (e instanceof Failure) return e;
    throw e;
  }
  throw new Error("expected a Failure");
}

// the sync form of `assertThrows` stays imported for the tests that need it
void assertThrows;
void instantText;
