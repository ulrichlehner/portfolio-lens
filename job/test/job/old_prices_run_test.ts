// Whole runs with prices that ended before the valuation date, and with a provider that asked Lens to wait (change
// keep-comparison-with-old-prices). Everything is synthetic.
import { assert, assertEquals } from "@std/assert";
import { join } from "node:path";
import * as PageDataWriter from "../../src/data/page_data_writer.ts";
import type { HttpGet } from "../../src/http/http_get.ts";
import * as LensConfig from "../../src/job/lens_config.ts";
import { FakePpServer, FILE_ID } from "../support/fake_pp_server.ts";
import { lensRun } from "../support/run_support.ts";
import * as Performance from "../support/synthetic_performance.ts";
import { ALL_WORLD_ETF, SyntheticProviders } from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token";
const NOW = "2026-07-20T08:00:00Z";
const LAST_PRICE = "2026-07-09";

// deno-lint-ignore no-explicit-any
type Json = any;

const envOf = (pp: FakePpServer, temp: TempFolder, key: string) => ({
  [LensConfig.PP_URL]: pp.baseUrl(),
  [LensConfig.PP_TOKEN]: TOKEN,
  [LensConfig.EULERPOOL_API_KEY]: key,
  [LensConfig.LOCAL_STORAGE_CONFIRMED]: "true",
  [LensConfig.CACHE_DIR]: join(temp.root, "cache"),
  [LensConfig.OUTPUT_DIR]: join(temp.root, "out"),
  [LensConfig.BENCHMARK]: ALL_WORLD_ETF,
});
const read = (temp: TempFolder, name: string): Json => JSON.parse(Deno.readTextFileSync(join(temp.root, "out", name)));

Deno.test("old prices: every available period is compared up to the last price day", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 40, false, LAST_PRICE);
  const providers = new SyntheticProviders();
  const http = Performance.withBenchmark(providers.get, ALL_WORLD_ETF, LAST_PRICE);
  await lensRun(envOf(pp, temp, "synthetic-key-one"), temp.root, http, NOW);
  await providers.settled();

  const data = read(temp, PageDataWriter.FILE);
  assertEquals(data.performance.valuationDate, "2026-07-20");
  const available = data.performance.periods.filter((p: Json) => p.available);
  assert(available.length > 1);
  for (const window of available) {
    assertEquals(window.closing, LAST_PRICE);
    const period = data.periods.find((p: Json) => p.kind === window.kind);
    assert(period.beforeTax != null, `${window.kind} is compared`);
  }
  // the price history of the positions needs the days between the comparison date and today
  const tail = pp.requests().filter((r) =>
    r.path.startsWith(`/v1/files/${FILE_ID}/performance/instruments?openingDate=${LAST_PRICE}&closingDate=2026-07-20`)
  );
  assertEquals(tail.length, 1);
});

Deno.test("old prices: a wait the provider asked for holds for its key and ends with a new key", async () => {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 40);
  const providers = new SyntheticProviders();
  const answers = Performance.withBenchmark(providers.get, ALL_WORLD_ETF);
  let limited = true;
  let asked = 0;
  const http: HttpGet = (url, headers) => {
    if (url.hostname !== "api.eulerpool.com") return answers(url, headers);
    asked++;
    if (limited) return Promise.resolve({ status: 429, body: "", headers: { "Retry-After": ["864000"] } });
    return answers(url, headers);
  };
  await lensRun(envOf(pp, temp, "synthetic-key-one"), temp.root, http, NOW);
  assert(asked > 0);

  limited = false;
  asked = 0;
  await lensRun(envOf(pp, temp, "synthetic-key-one"), temp.root, http, "2026-07-20T09:00:00Z");
  assertEquals(asked, 0, "the same key keeps to the wait");

  await lensRun(envOf(pp, temp, "synthetic-key-two"), temp.root, http, "2026-07-20T10:00:00Z");
  await providers.settled();
  assert(asked > 0, "the new key asks at once");
  assertEquals(read(temp, "status.json").benchmark.state, "ok");
});
