// Port of LargePortfolioTest: about 4,000 companies, 200 instruments, a benchmark and every kind of signal in one run.
//
// The page data is checked against the fingerprints of `large.fingerprint.json` (the gate of task 19.2), its schema and
// its size budget. Moved to phase 6 (the classic page `lens-classic.html` and its figures): `large.figures.sha256`
// (`PageFigures.snapshot`), `PageDataTest.assertParity`, the size of the classic page (3.2 MB), its element count
// (30,000), the markup (`perf-data`, the `variant` blocks per available period, `data-signal`, the Review section with
// its signal elements, the merged tile label `data-zoom="all"` and "Click to explore"). The facts those assertions stand
// for are checked on the data: the signals counted per kind, the merged company members and the group tails.
import { assert, assertEquals, assertGreater, assertLess } from "@std/assert";
import { join } from "node:path";
import * as PageDataWriter from "../../src/data/page_data_writer.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { LensRun } from "../../src/job/lens_run.ts";
import { assertGoldenFingerprint } from "../support/golden.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { environment, settingsOf } from "../support/run_support.ts";
import { pageDataSchema, problems } from "../support/schema_check.ts";
import * as Performance from "../support/synthetic_performance.ts";
import { SyntheticUniverse } from "../support/synthetic_universe.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";
const SIGNAL_KINDS = 8;

Deno.test("LargePortfolioTest.testPageOfFourThousandCompanies", async () => {
  using temp = new TempFolder();
  const universe = new SyntheticUniverse(4000, 10, 20).concentrated(36).withSmallPositions();
  {
    await using pp = new FakePpServer(TOKEN).serve("/v1/version", "pp/version.json").serve(
      "/v1/files",
      "pp/files-one.json",
    );
    pp.answer(`/v1/files/${FILE_ID}/holdings`, 200, universe.holdingsJson());
    pp.answer(`/v1/files/${FILE_ID}/instruments`, 200, universe.instrumentsJson());
    // four periods of performance data for 200 instruments and a benchmark
    Performance.serve(pp, 200, true);
    const env = {
      [LensConfig.PP_URL]: pp.baseUrl(),
      [LensConfig.PP_TOKEN]: TOKEN,
      [LensConfig.EULERPOOL_API_KEY]: "synthetic-key",
      [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
      [LensConfig.RUN_TIMEOUT]: "PT5M",
      [LensConfig.BENCHMARK]: "IE00BK5BQT80",
      [LensConfig.CACHE_DIR]: join(temp.root, "cache"),
      [LensConfig.OUTPUT_DIR]: join(temp.root, "out"),
    };
    await new LensRun(
      settingsOf(env, temp.root),
      environment(Performance.withBenchmark(universe.get, "IE00BK5BQT80"), "2026-07-20T08:00:00Z"),
    ).run();
  }
  const page = Deno.readTextFileSync(join(temp.root, "out", "index.html"));
  assert(page.includes("Invented Company 1 Inc."));
  // the page data of the large portfolio: a fingerprint per part, since the whole file is too large for a golden file
  const pageData = Deno.readTextFileSync(join(temp.root, "out", PageDataWriter.FILE));
  const pageDataBytes = new TextEncoder().encode(pageData).length;
  assertLess(pageDataBytes, 12_000_000, "page data size " + pageDataBytes);
  const json = JSON.parse(pageData);
  assertEquals(problems(pageDataSchema(), json), []);
  await assertGoldenFingerprint("large", pageData);

  // moved to phase 6: the figures hash of the classic page and its parity with the data
  // the Review section holds the signals of 200 instruments and 30 funds
  assertGreater(json.signalCount, 100, "signals " + json.signalCount);
  assertEquals(Object.keys(json.signals.kinds).length, SIGNAL_KINDS);
  // the merged tile can be explored: the companies are rows of the data, and the groups have rows to explore
  assertGreater(json.lookThrough.COMPANY.rows.length, 1000, "company rows " + json.lookThrough.COMPANY.rows.length);
  assertGreater(json.lookThrough.SECTOR.rows.length, 0, "group tails can be explored");
  // the default budget covers the first fill of 4,000 companies in one day
  const status = JSON.parse(Deno.readTextFileSync(join(temp.root, "out/status.json")));
  const kinds = status.signals.kinds;
  assertEquals(kinds["fund-duplication"].count, 45, JSON.stringify(kinds));
  assert(kinds["held-via-funds"].count >= 30, JSON.stringify(kinds));
  // every kind fires, so the size budget covers a Review section with all of them
  assertEquals(Object.keys(kinds).length, SIGNAL_KINDS);
  for (const [kind, value] of Object.entries(kinds)) {
    assertGreater((value as { count: number }).count, 0, `${kind} ${JSON.stringify(kinds)}`);
  }
  assert(kinds["lot-at-loss"].count >= 40, JSON.stringify(kinds));
  assertEquals(status.pendingLookups, 0, JSON.stringify(status));
  assertLess(status.budget.usedUnits, 20000, JSON.stringify(status));
});
