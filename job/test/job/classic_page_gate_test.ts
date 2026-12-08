// Gate of task 22.2: the classic page the TypeScript job writes on the two golden portfolios is byte for byte the page
// the Java job writes. `test/data/java_page_vectors.json` holds the SHA-256 and the length of the Java pages (written by the
// Java `JavaVectorsTest`, which is gone: the file is fixed test data); the runs are those of `PageDataTest` (standard and performance).
// The figures of these pages equal the golden files `*.figures.txt` in `PageDataTest.testStandardPortfolio` and
// `PageDataTest.testPortfolioWithPerformance`, and those of the large portfolio in `LargePortfolioTest`.
import { assertEquals } from "@std/assert";
import { join } from "node:path";
import { classic } from "../../src/page/page_writer.ts";
import { FakePpServer } from "../support/fake_pp_server.ts";
import { hash } from "../support/golden.ts";
import { lensRun } from "../support/run_support.ts";
import * as Performance from "../support/synthetic_performance.ts";
import { ALL_WORLD_ETF, SyntheticProviders } from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";

const TOKEN = "synthetic-pp-token-7f3a";
const KEY = "synthetic-provider-key-91c2";

interface Digest {
  readonly sha256: string;
  readonly length: number;
}

const vectors = JSON.parse(
  Deno.readTextFileSync(new URL("../data/java_page_vectors.json", import.meta.url)),
).classicPage as Record<string, Digest>;

/** The classic page of the run that `PageDataTest` makes: the fixed clock and the synthetic answers. */
async function classicPage(name: string): Promise<string> {
  using temp = new TempFolder();
  await using pp = new FakePpServer(TOKEN).serveStandard();
  let http = new SyntheticProviders().get;
  const extra: Record<string, string> = {};
  if (name === "performance") {
    Performance.serve(pp, 20);
    http = Performance.withBenchmark(new SyntheticProviders().get, ALL_WORLD_ETF);
    extra.LENS_BENCHMARK = ALL_WORLD_ETF;
  }
  const env = {
    LENS_PP_URL: pp.baseUrl(),
    LENS_PP_TOKEN: TOKEN,
    LENS_EULERPOOL_API_KEY: KEY,
    LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED: "true",
    LENS_CACHE_DIR: join(temp.root, "cache"),
    LENS_OUTPUT_DIR: join(temp.root, "out"),
    ...extra,
  };
  await lensRun(env, temp.root, http, "2026-07-20T08:00:00Z");
  return Deno.readTextFileSync(classic(join(temp.root, "out")));
}

for (const name of ["standard", "performance"]) {
  Deno.test(`ClassicPageGate.testClassicPageOfThe${name === "standard" ? "Standard" : "Performance"}PortfolioIsByteIdenticalToJava`, async () => {
    const page = await classicPage(name);
    const expected = vectors[name];
    assertEquals({ sha256: await hash(page), length: page.length }, expected);
  });
}
