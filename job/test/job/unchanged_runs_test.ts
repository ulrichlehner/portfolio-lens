// Port of UnchangedRunsTest: runs on an unchanged portfolio, including companies the provider and the register do not
// know: later runs make almost no requests and never resolve less than earlier ones. Every test is ported; no assertion
// moves to phase 6. The Java test that no thread named "lens-*" runs after a cut run becomes: no provider request is
// still in flight when the run returns (the lookups are promises, not threads).
import { assert, assertEquals, assertFalse } from "@std/assert";
import { join } from "node:path";
import type { HttpGet } from "../../src/http/http_get.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { LensRun } from "../../src/job/lens_run.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { environment, LogCapture, plusHours, plusMinutes, settingsOf } from "../support/run_support.ts";
import { companyIsin, SyntheticUniverse } from "../support/synthetic_universe.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";
const COUNTS = /resolved=(\d+), assumed=(\d+)/;
const START = "2026-07-20T08:00:00Z";

interface Outcome {
  readonly resolved: number;
  readonly requests: number;
  readonly byPath: ReadonlyMap<string, number>;
  readonly log: readonly string[];
}

class Runs implements Disposable {
  readonly temp = new TempFolder();
  readonly log = new LogCapture(false);
  now = START;
  /** Provider requests that have not answered yet. */
  inFlight = 0;

  async run(universe: SyntheticUniverse, extra: Record<string, string> = {}): Promise<Outcome> {
    universe.resetCounts();
    this.log.clear();
    {
      await using pp = new FakePpServer(TOKEN).serve("/v1/version", "pp/version.json").serve(
        "/v1/files",
        "pp/files-one.json",
      );
      pp.answer(`/v1/files/${FILE_ID}/holdings`, 200, universe.holdingsJson());
      pp.answer(`/v1/files/${FILE_ID}/instruments`, 200, universe.instrumentsJson());
      const env: Record<string, string> = {
        [LensConfig.PP_URL]: pp.baseUrl(),
        [LensConfig.PP_TOKEN]: TOKEN,
        [LensConfig.EULERPOOL_API_KEY]: "synthetic-key",
        [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
        [LensConfig.CACHE_DIR]: join(this.temp.root, "cache"),
        [LensConfig.OUTPUT_DIR]: join(this.temp.root, "out"),
        [LensConfig.BENCHMARK]: LensConfig.NO_BENCHMARK,
        ...extra,
      };
      const counted: HttpGet = async (url, headers) => {
        if (url.hostname !== "127.0.0.1") this.inFlight++;
        try {
          return await universe.get(url, headers);
        } finally {
          if (url.hostname !== "127.0.0.1") this.inFlight--;
        }
      };
      await new LensRun(settingsOf(env, this.temp.root), environment(counted, this.now)).run();
    }
    const lines = this.log.lines();
    let resolved = -1;
    for (const line of lines) {
      const m = COUNTS.exec(line);
      if (m != null) resolved = Number(m[1]) + Number(m[2]);
    }
    return { resolved, requests: universe.providerRequests(), byPath: universe.requestsByPath(), log: lines };
  }

  [Symbol.dispose](): void {
    this.log[Symbol.dispose]();
    this.temp[Symbol.dispose]();
  }
}

const show = (o: Outcome) => `requests ${o.requests} ${JSON.stringify([...o.byPath])}`;

Deno.test("UnchangedRunsTest.testLaterRunsOnUnchangedInputMakeAlmostNoRequests", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  const first = await r.run(universe);
  const results: Outcome[] = [];
  for (let i = 0; i < 3; i++) {
    r.now = plusMinutes(r.now, 10);
    results.push(await r.run(universe));
  }
  for (const later of results) {
    assert(later.resolved >= first.resolved, `${first.resolved} then ${later.resolved}`);
    assert(later.requests <= 5, show(later));
  }
});

/**
 * Directly held shares that no fund holds are classified only as held instruments, one of them after a composition
 * answer that cannot be read, and two companies have profiles with fields of unexpected types. After the first run
 * nothing is requested again and no resolution is lost.
 */
Deno.test("UnchangedRunsTest.testHeldShareOutsideFundsAndAwkwardProfilesSettleAtZeroRequests", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  universe.addDirectOutsideFunds(2);
  universe.awkwardProfile(companyIsin(30));
  universe.awkwardProfile(companyIsin(31));
  // the second share outside funds gets a composition answer that cannot be read, so later runs defer its refresh and
  // classify nothing for it
  universe.malformedHoldings(companyIsin(601));
  const first = await r.run(universe);
  for (let i = 0; i < 4; i++) {
    r.now = plusMinutes(r.now, 10);
    const later = await r.run(universe);
    assert(later.resolved >= first.resolved, `${first.resolved} then ${later.resolved}`);
    assertEquals(later.requests, 0, show(later));
    const line = later.log.find((l) => l.startsWith("Breakdown classification"));
    assert(line != null);
    assertFalse(line.includes("NOT_RETRIEVED"), line);
  }
});

/**
 * A first run stopped by its time limit in the middle of the profile fill: later runs finish the fill, reach the
 * resolutions of an uninterrupted run and then make no requests.
 */
Deno.test("UnchangedRunsTest.testRunCutByTheTimeLimitFinishesLaterAndSettles", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  universe.addDirectOutsideFunds(1);
  universe.awkwardProfile(companyIsin(30));
  const first = await r.run(universe, { [LensConfig.RUN_TIMEOUT]: "PT0.3S" });
  let last = first;
  for (let i = 0; i < 4; i++) {
    r.now = plusMinutes(r.now, 10);
    last = await r.run(universe);
    assert(last.resolved >= first.resolved, `${first.resolved} then ${last.resolved}`);
  }
  assertEquals(last.requests, 0, show(last));
  const clean = new SyntheticUniverse(600, 4, 6);
  clean.addDirectOutsideFunds(1);
  clean.awkwardProfile(companyIsin(30));
  const reference = await r.run(clean, { [LensConfig.CACHE_DIR]: join(r.temp.root, "reference") });
  assertEquals(last.resolved, reference.resolved, `recovered ${last.resolved} of ${reference.resolved}`);
});

Deno.test("UnchangedRunsTest.testRunsAfterTransientErrorsSettleQuickly", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  universe.failEvery(97);
  const first = await r.run(universe);
  universe.failEvery(0);
  const results: Outcome[] = [];
  for (let i = 0; i < 4; i++) {
    r.now = plusMinutes(r.now, 10);
    results.push(await r.run(universe));
  }
  // the retries of the second run are allowed; after that only a handful of requests
  for (const later of results) assert(later.resolved >= first.resolved, `${first.resolved} then ${later.resolved}`);
  for (const later of results.slice(1)) assert(later.requests <= 5, show(later));
});

Deno.test("UnchangedRunsTest.testOneAlwaysFailingCompanyDoesNotMakeEveryRunExpensive", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  universe.alwaysFail(companyIsin(20));
  const first = await r.run(universe);
  const results: Outcome[] = [];
  for (let i = 0; i < 4; i++) {
    r.now = plusMinutes(r.now, 10);
    results.push(await r.run(universe));
  }
  for (const later of results) {
    assert(later.resolved >= first.resolved, `${first.resolved} then ${later.resolved}`);
    assert(later.requests <= 5, show(later));
  }
});

Deno.test("UnchangedRunsTest.testStoppedLookupsNameTheActualLimit", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(300, 2, 3);
  // every second answer fails: failures in a row put the account on hold
  universe.failEvery(2);
  const first = await r.run(universe);
  const line = first.log.find((l) => l.startsWith("Breakdown classification"));
  assert(line != null);
  assertFalse(line.includes("BUDGET_EXHAUSTED"), "the budget is not used up: " + line);
  const status = JSON.parse(Deno.readTextFileSync(join(r.temp.root, "out/status.json")));
  assertFalse(status.budget.exhausted, JSON.stringify(status));
  // the resolutions recover once the provider answers again
  universe.failEvery(0);
  let resolved = first.resolved;
  for (let i = 0; i < 6; i++) {
    r.now = plusHours(r.now, 2);
    const next = await r.run(universe);
    assert(next.resolved >= resolved, `${resolved} then ${next.resolved}`);
    resolved = next.resolved;
  }
  const clean = new SyntheticUniverse(300, 2, 3);
  r.now = START;
  const reference = await r.run(clean, { [LensConfig.CACHE_DIR]: join(r.temp.root, "reference") });
  assertEquals(resolved, reference.resolved, `recovered ${resolved} of ${reference.resolved}`);
});

/**
 * A run that received compositions but ended before it stored them (its time limit or its end cut the write) leaves a
 * state that marks those funds as done. The next run requests them again instead of waiting for the 24-hour cadence, and
 * reaches the resolutions of a clean run.
 */
Deno.test("UnchangedRunsTest.testCompositionNotStoredByAnEarlierRunIsRequestedAgain", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  const first = await r.run(universe);
  const compositions = join(r.temp.root, "cache", "compositions");
  for (const file of [...Deno.readDirSync(compositions)].filter((f) => f.name.endsWith(".composition"))) {
    Deno.removeSync(join(compositions, file.name));
  }
  r.now = plusMinutes(r.now, 10);
  const next = await r.run(universe);
  assertEquals(
    next.byPath.get("api.eulerpool.com/api/1/etf/holdings/{isin}") ?? 0,
    4,
    `fund compositions requested: ${show(next)}`,
  );
  assertEquals(next.resolved, first.resolved, `recovered ${next.resolved} of ${first.resolved}`);
  r.now = plusMinutes(r.now, 10);
  const settled = await r.run(universe);
  assertEquals(settled.requests, 0, show(settled));
});

/** A run cut by its time limit has stopped all its lookups when it returns. */
Deno.test("UnchangedRunsTest.testRunCutByTheTimeLimitLeavesNoLookupRunning", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  await r.run(universe, { [LensConfig.RUN_TIMEOUT]: "PT0.05S" });
  assertEquals(r.inFlight, 0, "still running: lookups in flight");
});
