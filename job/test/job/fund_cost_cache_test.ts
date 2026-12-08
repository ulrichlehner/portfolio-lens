// Port of FundCostCacheTest: the TER cache of the Strategy view (change strategy-check, spec "Fund running costs").
import { assert, assertEquals, assertFalse } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import { FILE, fresh, FundCostCache } from "../../src/job/fund_cost_cache.ts";
import { assertDec } from "../support/decimal.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";

Deno.test("FundCostCacheTest.testEntriesSurviveAStoreAndLoad", () => {
  using temporary = new TempFolder();
  const cache = new FundCostCache(temporary.newFolder());
  const day = "2026-05-20";
  cache.store(
    new Map([["IE00BK5BQT80", { ter: new Dec("0.0022"), fetched: day }], ["LU0000000001", {
      ter: null,
      fetched: day,
    }]]),
  );
  const loaded = cache.load();
  assertDec(loaded.get("IE00BK5BQT80")!.ter, "0.0022");
  // a fund without a TER is recorded as asked, so it is not asked again on every run
  assertEquals(loaded.get("LU0000000001")!.ter, null);
  assertEquals(loaded.get("LU0000000001")!.fetched, day);
});

Deno.test("FundCostCacheTest.testEntryIsFreshFor30Days", () => {
  const entry = { ter: null, fetched: "2026-05-01" };
  assert(fresh(entry, "2026-05-30"));
  assertFalse(fresh(entry, "2026-05-31"));
});

Deno.test("FundCostCacheTest.testBrokenOrOtherVersionFileIsDeleted", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const file = `${directory}/${FILE}`;
  Deno.writeTextFileSync(file, '{"version":2,"funds":{}}');
  assertEquals(new FundCostCache(directory).load().size, 0);
  assertFalse(exists(file));
  Deno.writeTextFileSync(file, "not json");
  assertEquals(new FundCostCache(directory).load().size, 0);
  assertFalse(exists(file));
});
