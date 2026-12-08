// Port of NetCashRunTest: funds whose identified holdings sum to more than 100%, balanced by negative cash and currency
// rows without identifier: the page uses the real weights and shows the net cash on its own.
//
// The Java tests read the classic page (the sentences "Not shown: net cash of funds ...", "includes net cash -3",
// "Rejected: negative net cash ...", the chart rects and their widths); so do these (phase 6c). The same facts in
// `lens-data.json` (the net cash category of the table, the status kind and explanation of the fund, and the
// non-negative shares of the coverage segments) are checked as well.
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { join } from "node:path";
import * as PageDataWriter from "../../src/data/page_data_writer.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { LensRun } from "../../src/job/lens_run.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { classic } from "../../src/page/page_writer.ts";
import { environment, plusMinutes, settingsOf } from "../support/run_support.ts";
import { fundIsin, SyntheticUniverse } from "../support/synthetic_universe.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";

// deno-lint-ignore no-explicit-any
type Json = any;

class Runs implements Disposable {
  readonly temp = new TempFolder();
  now = "2026-07-20T08:00:00Z";

  async run(universe: SyntheticUniverse): Promise<void> {
    universe.resetCounts();
    await using pp = new FakePpServer(TOKEN).serve("/v1/version", "pp/version.json").serve(
      "/v1/files",
      "pp/files-one.json",
    );
    pp.answer(`/v1/files/${FILE_ID}/holdings`, 200, universe.holdingsJson());
    pp.answer(`/v1/files/${FILE_ID}/instruments`, 200, universe.instrumentsJson());
    const env = {
      [LensConfig.PP_URL]: pp.baseUrl(),
      [LensConfig.PP_TOKEN]: TOKEN,
      [LensConfig.EULERPOOL_API_KEY]: "synthetic-key",
      [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
      [LensConfig.CACHE_DIR]: join(this.temp.root, "cache"),
      [LensConfig.OUTPUT_DIR]: join(this.temp.root, "out"),
    };
    await new LensRun(settingsOf(env, this.temp.root), environment(universe.get, this.now)).run();
  }

  /** The classic page the run wrote. */
  page(): string {
    return Deno.readTextFileSync(classic(join(this.temp.root, "out")));
  }

  /** The page data text and tree. */
  data(): { text: string; json: Json } {
    const text = Deno.readTextFileSync(join(this.temp.root, "out", PageDataWriter.FILE));
    return { text, json: JSON.parse(text) };
  }

  [Symbol.dispose](): void {
    this.temp[Symbol.dispose]();
  }
}

const compositionRequests = (universe: SyntheticUniverse) =>
  universe.requestsByPath().get("api.eulerpool.com/api/1/etf/holdings/{isin}") ?? 0;

const fundStatus = (json: Json, label: string): Json => json.dataStatus.funds.find((f: Json) => f.fundLabel === label);

Deno.test("NetCashRunTest.testFundWithNetCashIsUsedAndTheNetCashShownOnItsOwn", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(60, 2, 0);
  universe.netCash(fundIsin(0), -3);
  await r.run(universe);

  const { text, json } = r.data();
  const net = JSON.stringify(json).match(
    /"key":"CATEGORY\|NET_CASH","label":"Net cash of funds","share":(-[0-9.]+),"value":(-[0-9.]+)/,
  );
  assert(net != null, "a net cash row of the table");
  assert(Number(net[1]) < 0 && Number(net[2]) < 0, "net cash is shown as it is: negative");
  const page = r.page();
  assert(page.includes("Net cash of funds"), "table row and summary item");
  const note = page.indexOf("Not shown: net cash of funds");
  assert(note > 0, "note under treemap and coverage bar");
  assert(page.indexOf("Not shown: net cash of funds", note + 1) > 0, "a note under both charts");
  assert(
    /^Not shown: net cash of funds EUR -[0-9.,]+ \(-[0-9.,]+/s.test(page.substring(note, note + 60)),
    page.substring(note, note + 60),
  );
  assert(page.includes("includes net cash -3"), "data status row of the fund");
  assertFalse(page.includes("Rejected"), "no fund is rejected");
  assertFalse(page.includes("USD CASH"), "cash rows are never shown by name");
  assertFalse(/(width|height)="-/.test(page), "no negative chart segment");
  let rectWidth = 0;
  for (const m of page.matchAll(/<rect class="cov-[a-z-]+" x="\d+" y="0" width="(\d+)"/g)) rectWidth += Number(m[1]);
  assert(rectWidth > 0 && rectWidth <= 1000, "coverage bar within its width: " + rectWidth);
  // the fund with net cash is used: its status is OK and it names its companies
  const status = fundStatus(json, "Invented Fund 1");
  assertEquals(status.kind, "OK", "data status row of the fund");
  assertEquals(status.usableData, true);
  assertFalse(JSON.stringify(json.dataStatus).includes("REJECTED"), "no fund is rejected");
  assertFalse(text.includes("USD CASH"), "cash rows are never shown by name");
  // no negative chart segment: every segment of the coverage bar has a share of zero or more, within its width
  const segments = json.lookThrough.COMPANY.coverage.segments;
  assert(segments.every((s: Json) => s.fraction >= 0 && s.value >= 0), "no negative chart segment");
  const width = segments.reduce((sum: number, s: Json) => sum + Math.floor(s.fraction * 1000), 0);
  assert(width > 0, "coverage bar has a width: " + width);
});

Deno.test("NetCashRunTest.testPageWithoutNetCashShowsNoNetCashLine", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(60, 2, 0);
  await r.run(universe);
  const { text } = r.data();
  assertFalse(r.page().includes("Net cash of funds"));
  assertFalse(r.page().includes("Not shown: net cash"));
  assertFalse(text.includes("Net cash of funds"));
  assertFalse(text.includes("NET_CASH"));
});

Deno.test("NetCashRunTest.testNetCashBeyondTheLimitIsRejectedWithItsReason", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(60, 2, 0);
  universe.netCash(fundIsin(0), -12);
  await r.run(universe);
  const { text, json } = r.data();
  assert(r.page().includes("Rejected: negative net cash beyond 10"), "data status names the reason");
  assertFalse(r.page().includes("Not shown: net cash"));
  // the data status names the reason too
  const status = fundStatus(json, "Invented Fund 1");
  assertEquals(status.kind, "REJECTED_NET_CASH_BEYOND_LIMIT");
  assertStringIncludes(status.explanation, "negative cash balance beyond 10");
  assertFalse(text.includes('NET_CASH"'), "no net cash shown for a rejected fund");
  assertFalse(text.includes("Net cash of funds"));
});

/**
 * A fund rejected under the earlier rules is requested and evaluated again by the first run after the upgrade, although
 * its input is unchanged and its fund cadence has not passed.
 */
Deno.test("NetCashRunTest.testFundRejectedUnderOlderRulesIsEvaluatedAgainAfterTheUpgrade", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(60, 2, 0);
  // the first run rejects the fund, as the old rule did for any negative net
  universe.netCash(fundIsin(0), -12);
  await r.run(universe);
  assertEquals(compositionRequests(universe), 2);
  assertStringIncludes(r.data().text, "REJECTED_NET_CASH");
  assert(r.page().includes("Rejected: negative net cash"));

  // the state as an earlier version wrote it: no rules version, another fingerprint
  const stateFile = join(r.temp.root, "cache", "state.json");
  const state = JSON.parse(Deno.readTextFileSync(stateFile));
  delete state.validationRules;
  state.fingerprint = "written-by-an-earlier-version";
  Deno.writeTextFileSync(stateFile, JSON.stringify(state, null, 2));

  // the provider's answer would now be accepted
  universe.netCash(fundIsin(0), -3);
  r.now = plusMinutes(r.now, 10);
  await r.run(universe);
  assertEquals(compositionRequests(universe), 1, "only the rejected fund is requested again");
  assertStringIncludes(r.data().text, "Net cash of funds");
  assert(r.page().includes("includes net cash -3"));
  assertFalse(r.page().includes("Rejected"));
  assertFalse(r.data().text.includes("REJECTED"));

  // the next run on unchanged input does not request it again
  r.now = plusMinutes(r.now, 10);
  await r.run(universe);
  assertEquals(compositionRequests(universe), 0);
});

Deno.test("NetCashRunTest.testWithoutTheRulesChangeARejectedFundWaitsForItsCadence", async () => {
  using r = new Runs();
  const universe = new SyntheticUniverse(60, 2, 0);
  universe.netCash(fundIsin(0), -12);
  await r.run(universe);
  universe.netCash(fundIsin(0), -3);
  r.now = plusMinutes(r.now, 10);
  await r.run(universe);
  assertEquals(compositionRequests(universe), 0);
});
