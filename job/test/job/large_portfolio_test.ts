// Port of LargePortfolioTest: about 4,000 companies, 200 instruments, a benchmark and every kind of signal in one run.
//
// The page data is checked against the fingerprints of `large.fingerprint.json` (the gate of task 19.2), its schema and
// its size budget; the classic page `lens-classic.html` against its figures (`large.figures.sha256`), the parity of those
// figures with the data, its size (3.2 MB), its element count (30,000) and its markup (`perf-data`, the `variant` blocks
// per available period, `data-signal`, the Review section with its signal elements, the merged tile label
// `data-zoom="all"` and "Click to explore"). The facts the data holds are checked on it too: the signals counted per
// kind, the merged company members and the group tails.
import { assert, assertEquals, assertGreater, assertLess } from "@std/assert";
import { join } from "node:path";
import * as PageDataWriter from "../../src/data/page_data_writer.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { LensRun } from "../../src/job/lens_run.ts";
import { assertGoldenFingerprint, assertGoldenText, hash } from "../support/golden.ts";
import { assertParity, snapshot } from "../support/page_figures.ts";
import { classic } from "../../src/page/page_writer.ts";
import { occurrences } from "../support/page_run.ts";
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
  const page = Deno.readTextFileSync(classic(join(temp.root, "out")));
  const bytes = new TextEncoder().encode(page).length;
  const elements = [...page.matchAll(/<[a-zA-Z]/g)].length;
  console.log(`LARGE PORTFOLIO: bytes=${bytes} elements=${elements}`);
  assert(page.includes("Invented Company 1 Inc."));
  // the page data of the large portfolio: a fingerprint per part, since the whole file is too large for a golden file
  const pageData = Deno.readTextFileSync(join(temp.root, "out", PageDataWriter.FILE));
  const pageDataBytes = new TextEncoder().encode(pageData).length;
  assertLess(pageDataBytes, 12_000_000, "page data size " + pageDataBytes);
  const json = JSON.parse(pageData);
  assertEquals(problems(pageDataSchema(), json), []);
  await assertGoldenFingerprint("large", pageData);

  // the figures of the page as a hash, and every figure of the page in the data
  assertGoldenText("large.figures.sha256", await hash(snapshot(page)) + "\n");
  assertParity(page, pageData);
  // the default period is markup and the others are data the script builds from (change more-periods, D2), so
  // every available period of the 200 instruments fits the same budget
  assert(page.includes('id="perf-data"'));
  assert(page.includes('data-id="instruments"'));
  const available =
    [...page.matchAll(/id="perf-tab-[A-Z_]+"[^>]*aria-selected="(true|false)" tabindex="-?[01]">/g)].length;
  // per available period: key figures with instruments, bridge, kinds and the Overview; and the open lots once
  assertEquals(occurrences(page, '<div class="variant'), available * 4 + 1);
  assert(page.includes('data-period="THREE_YEARS"'));
  // the Review section holds the signals of 200 instruments and 30 funds, within the same budget
  const review = page.substring(page.indexOf('<section id="review"'), page.indexOf('<section id="exposure"'));
  const signals = occurrences(review, '<details class="signal"');
  console.log(`LARGE PORTFOLIO SIGNALS: ${signals} review bytes=${review.length}`);
  assertGreater(signals, 100, "signals " + signals);
  assert(page.includes('data-signal="'));
  // a few MB at most for about 4,000 companies (finding of the first real run: 21.8 MB); the bet scoreboard adds about 75 KB for 200 instruments
  assertLess(bytes, 3_200_000, "page size " + bytes);
  assertLess(elements, 30_000, "elements " + elements);
  // the merged tile can be explored: its members are in the embedded data and match its label
  const start = page.indexOf('<script type="application/json" id="lens-data">');
  const data = JSON.parse(page.substring(page.indexOf(">", start) + 1, page.indexOf("</script>", start)));
  const allMembers = data.m.COMPANY.all.length;
  assertGreater(allMembers, 1000, "merged members " + allMembers);
  const label = `${allMembers.toLocaleString("en-US")} companies, `;
  assert(page.includes('data-zoom="all" aria-label="' + label), "label with " + label);
  assert(page.includes("Click to explore"));
  assertGreater(Object.keys(data.m.SECTOR).length, 0, "group tails can be explored"); // the Review section holds the signals of 200 instruments and 30 funds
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
