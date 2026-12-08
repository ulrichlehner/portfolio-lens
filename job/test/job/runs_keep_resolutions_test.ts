// Port of RunsKeepResolutionsTest: a later run never resolves less than an earlier one because of budget, time or
// failures. Every test is ported; no assertion moves to phase 6.
import { assert, assertEquals } from "@std/assert";
import { join } from "node:path";
import * as LensConfig from "../../src/job/lens_config.ts";
import { LensRun } from "../../src/job/lens_run.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { environment, LogCapture, plusHours, plusMinutes, settingsOf } from "../support/run_support.ts";
import { SyntheticUniverse } from "../support/synthetic_universe.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";
const COUNTS = /resolved=(\d+), assumed=(\d+)/;

class Runs implements Disposable {
  readonly temp = new TempFolder();
  readonly log = new LogCapture(false);
  now = "2026-07-20T08:00:00Z";

  /** One run; the number resolved or assumed, from the first classification line of its log. */
  async run(universe: SyntheticUniverse, extra: Record<string, string> = {}): Promise<number> {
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
      ...extra,
    };
    const settings = settingsOf(env, this.temp.root);
    this.log.clear();
    await new LensRun(settings, environment(universe.get, this.now)).run();
    for (const line of this.log.lines()) {
      const m = COUNTS.exec(line);
      if (m != null) return Number(m[1]) + Number(m[2]);
    }
    throw new Error("no classification line in " + this.log.lines());
  }

  [Symbol.dispose](): void {
    this.log[Symbol.dispose]();
    this.temp[Symbol.dispose]();
  }
}

Deno.test("RunsKeepResolutionsTest.testExhaustedBudgetKeepsEarlierResolutions", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  const first = await r.run(universe, { [LensConfig.REQUEST_BUDGET]: "700" });
  r.now = plusMinutes(r.now, 10);
  const second = await r.run(universe, { [LensConfig.REQUEST_BUDGET]: "700" });
  assert(second >= first, `first ${first}, second ${second} ${r.log.lines()}`);
});

Deno.test("RunsKeepResolutionsTest.testTransientFailuresKeepEarlierResolutions", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  const first = await r.run(universe);
  universe.failEvery(7);
  r.now = plusHours(r.now, 25);
  const second = await r.run(universe);
  assert(second >= first, `first ${first}, second ${second} ${r.log.lines()}`);
});

Deno.test("RunsKeepResolutionsTest.testRunTimeLimitKeepsEarlierResolutionsAndContinues", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(600, 4, 6);
  const full = await r.run(new SyntheticUniverse(600, 4, 6), { [LensConfig.CACHE_DIR]: join(r.temp.root, "other") });
  const first = await r.run(universe, { [LensConfig.RUN_TIMEOUT]: "PT0.5S" });
  let previous = first;
  for (let i = 0; i < 8; i++) {
    r.now = plusMinutes(r.now, 10);
    const next = await r.run(universe, { [LensConfig.RUN_TIMEOUT]: "PT0.5S" });
    assert(next >= previous, `run ${i + 2}: ${previous} then ${next}`);
    previous = next;
  }
  assertEquals(previous, full, `later runs reach the full result ${full}, got ${previous}`);
});
