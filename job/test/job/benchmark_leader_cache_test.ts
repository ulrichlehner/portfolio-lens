// Port of BenchmarkLeaderCacheTest: the kept answer of the benchmark's composition (change risk-budget, design D4), on
// invented values.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { plusDays } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import { BenchmarkLeaderCache, FILE, fresh } from "../../src/job/benchmark_leader_cache.ts";
import { assertDec } from "../support/decimal.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";

const ISIN = "IE00BK5BQT80";
const DAY = "2026-07-20";

Deno.test("BenchmarkLeaderCacheTest.testKeptAnswerAndFreshness", () => {
  using temporary = new TempFolder();
  const cache = new BenchmarkLeaderCache(temporary.newFolder());
  assertEquals(cache.load(), null);
  cache.store({ isin: ISIN, leader: { name: "Company A", share: new Dec("0.048") }, fetched: DAY });
  const entry = cache.load()!;
  assertEquals(entry.leader!.name, "Company A");
  assertDec(entry.leader!.share, "0.048");
  // spec "Kept answer": 12 days later it is still fresh, after 30 days it is asked again
  assert(fresh(entry, ISIN, plusDays(DAY, 12)));
  assertFalse(fresh(entry, ISIN, plusDays(DAY, 30)));
  // another benchmark is asked again at once
  assertFalse(fresh(entry, "IE00B4L5Y983", DAY));
});

Deno.test("BenchmarkLeaderCacheTest.testNoUsableCompositionIsKept", () => {
  // spec "No usable composition": the answer without a constituent is kept as well
  using temporary = new TempFolder();
  const cache = new BenchmarkLeaderCache(temporary.newFolder());
  cache.store({ isin: ISIN, leader: null, fetched: DAY });
  const entry = cache.load()!;
  assertEquals(entry.leader, null);
  assert(fresh(entry, ISIN, plusDays(DAY, 1)));
});

Deno.test("BenchmarkLeaderCacheTest.testBrokenOrOtherVersionIsDeleted", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const file = `${directory}/${FILE}`;
  Deno.writeTextFileSync(file, '{"version":99}');
  assertEquals(new BenchmarkLeaderCache(directory).load(), null);
  assertFalse(exists(file));
  Deno.writeTextFileSync(file, "not json");
  assertEquals(new BenchmarkLeaderCache(directory).load(), null);
  assertFalse(exists(file));
});
