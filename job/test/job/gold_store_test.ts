// Port of GoldStoreTest: gold beside the benchmark (change lead-chart-and-gold, D2): its own cache file and its own
// status object. Every test is ported; no assertion moves to phase 6.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { join } from "node:path";
import { Dec } from "../../src/core/decimal.ts";
import { BenchmarkCache, data, FILE } from "../../src/job/benchmark_cache.ts";
import { DEFAULT_GOLD } from "../../src/job/lens_config.ts";
import { FILE as STATUS_FILE, StatusFile } from "../../src/job/status_file.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";

const prices = (isin: string) =>
  data(isin, "EUR", "EUR", new Map([["2026-03-02", new Dec("100")]]), new Map(), "2026-03-02", "2026-03-02");

Deno.test("GoldStoreTest.testGoldAndBenchmarkKeepTheirOwnFiles", () => {
  using temp = new TempFolder();
  const benchmark = new BenchmarkCache(temp.root);
  const gold = new BenchmarkCache(temp.root, "gold.json");
  benchmark.store(prices("IE00BK5BQT80"));
  gold.store(prices(DEFAULT_GOLD));
  assert(exists(join(temp.root, FILE)));
  assert(exists(join(temp.root, "gold.json")));
  assert(benchmark.load("IE00BK5BQT80", "EUR") != null);
  assert(gold.load(DEFAULT_GOLD, "EUR") != null);

  // another gold ISIN drops only the gold prices
  assertEquals(gold.load("IE00B579F325", "EUR"), null);
  assertFalse(exists(join(temp.root, "gold.json")));
  assert(benchmark.load("IE00BK5BQT80", "EUR") != null);
});

Deno.test("GoldStoreTest.testStatusHasTheGoldPriceRange", () => {
  using temp = new TempFolder();
  const status = StatusFile.read(temp.root);
  status.gold("OK", "2017-06-26", "2026-12-02");
  status.write(temp.root);
  const gold = JSON.parse(Deno.readTextFileSync(join(temp.root, STATUS_FILE))).gold;
  assertEquals(gold.firstPriceDate, "2017-06-26");
  assertEquals(gold.lastPriceDate, "2026-12-02");
});

Deno.test("GoldStoreTest.testStatusHasAGoldObjectWithoutTheIsin", () => {
  using temp = new TempFolder();
  const status = StatusFile.read(temp.root);
  status.benchmark("OK", "2020-01-02", "2026-03-02");
  status.gold("UNAVAILABLE", null, null);
  status.write(temp.root);
  const text = Deno.readTextFileSync(join(temp.root, STATUS_FILE));
  const json = JSON.parse(text);
  assertEquals(json.benchmark.state, "ok");
  // the oldest and the newest cached price day (change comparison-start, D6)
  assertEquals(json.benchmark.firstPriceDate, "2020-01-02");
  assertEquals(json.benchmark.lastPriceDate, "2026-03-02");
  assertEquals(json.gold.state, "unavailable");
  assertEquals(json.gold.reason, "prices unavailable");
  assertFalse("lastPriceDate" in json.gold);
  assertFalse("firstPriceDate" in json.gold);
  assertFalse(text.includes(DEFAULT_GOLD), text);
});
