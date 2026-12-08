// The cache directory is public interface: the Java job and the TypeScript job read each other's files. The Java test
// CacheFixtureTest records what the Java classes write for synthetic data in src/test/resources/recorded/job-cache/
// (the binary files of the enrichment cache as hex text, the JSON files as they are): the company enrichment cache, the
// benchmark cache, the benchmark leader cache and the fund cost cache. The tests here write the same data with the
// TypeScript classes, byte for byte, and read the recorded files.
import { assertEquals, assertNotEquals } from "@std/assert";
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import { companyProfile } from "../../src/core/company_profile.ts";
import { providerAccount } from "../../src/core/composition.ts";
import { compositionPersistencePolicy } from "../../src/core/composition_persistence_policy.ts";
import { plusDays } from "../../src/core/dates.ts";
import { Dec } from "../../src/core/decimal.ts";
import { registerRecord } from "../../src/core/register_record.ts";
import { revenueSplitOf } from "../../src/core/revenue_split.ts";
import { BenchmarkCache, data } from "../../src/job/benchmark_cache.ts";
import { BenchmarkLeaderCache } from "../../src/job/benchmark_leader_cache.ts";
import { type Entry, FundCostCache } from "../../src/job/fund_cost_cache.ts";
import { assertDec } from "../support/decimal.ts";
import { DAY, HOUR, MutableClock } from "../support/mutable_clock.ts";
import { TempFolder } from "../support/temp_folder.ts";

const RECORDED = decodeURIComponent(
  new URL("../../../src/test/resources/recorded/job-cache/", import.meta.url).pathname,
);
const START = "2026-01-01T12:00:00Z";
const HALF = "2026-01-01T12:00:00.500Z";
const ACCOUNT = providerAccount("synthetic", "local-test");
const OTHER_ACCOUNT = providerAccount("synthetic-two", "another");
const FIRST = "KY0000000001";
const SECOND = "XX0000000002";
const THIRD = "XX0000000003";
const BENCHMARK = "IE00BK5BQT80";
const SECTOR = "Synthetic Straße \u{1F600} \u0000 sector";
const GOLD_NAME = "Synthetic <Gold> & \"Bar\" \\ 'x' = é \t\n\u0001  ";

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** The files of a folder of the recorded cache by name; the hex text of a binary file is decoded. */
function recorded(folder: string): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  const names = [...Deno.readDirSync(RECORDED + folder)].map((entry) => entry.name).sort();
  for (const name of names) {
    const bytes = Deno.readFileSync(`${RECORDED}${folder}/${name}`);
    if (name.endsWith(".hex")) {
      const digits = new TextDecoder().decode(bytes).trim();
      out.set(name.replace(/\.hex$/, ""), Uint8Array.from(digits.match(/../g) ?? [], (pair) => parseInt(pair, 16)));
    } else out.set(name, bytes);
  }
  return out;
}

/** The files of a directory by name. */
function filesOf(directory: string): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const entry of [...Deno.readDirSync(directory)].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    out.set(entry.name, Deno.readFileSync(`${directory}/${entry.name}`));
  }
  return out;
}

/** A directory holding the recorded files of a folder. */
function directoryOf(temporary: TempFolder, folder: string): string {
  const directory = temporary.newFolder();
  for (const [name, bytes] of recorded(folder)) Deno.writeFileSync(`${directory}/${name}`, bytes);
  return directory;
}

function assertSameFiles(actual: Map<string, Uint8Array>, expected: Map<string, Uint8Array>, label: string) {
  assertEquals([...actual.keys()], [...expected.keys()], `the files of ${label}`);
  for (const [name, bytes] of actual) assertEquals(hex(bytes), hex(expected.get(name)!), `${label}/${name}`);
}

// the data of the Java test, field for field
const POLICY = compositionPersistencePolicy(ACCOUNT, "PERMITTED", null);
const OTHER_POLICY = compositionPersistencePolicy(OTHER_ACCOUNT, "PERMITTED", 30 * DAY);

const split = (isin: string, entries: [string, string, string][], retrieved: string) =>
  revenueSplitOf(
    isin,
    "2025-06-30",
    entries.map(([label, member, percentage]) => ({ label, member, percentage: new Dec(percentage) })),
    retrieved,
  )!;

/** The cache of the Java test: the clock is an hour after START. */
function fill(cache: CompanyEnrichmentCache) {
  cache.configure(POLICY, null);
  cache.putRegister(FIRST, registerRecord(FIRST, "SYNTHETICLEI00000001", "HK", "KY", START));
  cache.putRegister(SECOND, registerRecord(SECOND, "SYNTHETICLEI00000002", null, null, HALF));
  cache.putRegister(THIRD, null);
  const generation = cache.generation(ACCOUNT);
  cache.putProfile(
    ACCOUNT,
    FIRST,
    companyProfile(FIRST, "US", "USD", SECTOR, "Invented industry", new Dec("12.25"), START),
    generation,
  );
  cache.putProfile(ACCOUNT, SECOND, companyProfile(SECOND, null, null, null, null, null, HALF), generation);
  cache.putProfile(ACCOUNT, THIRD, null, generation);
  cache.putRevenue(
    ACCOUNT,
    FIRST,
    split(FIRST, [["United States", "country_US", "54"], ["Europe", "srt_EuropeMember", "36"]], START),
    generation,
  );
  cache.putRevenue(
    ACCOUNT,
    SECOND,
    split(SECOND, [["Germany", "country_DE", "1"], ["Asia", "srt_AsiaMember", "2"], [
      "Elsewhere",
      "x_ElsewhereMember",
      "4",
    ]], HALF),
    generation,
  );
  cache.putRevenue(ACCOUNT, THIRD, null, generation);
  // a second account has files of its own
  cache.configure(OTHER_POLICY, null);
  cache.putProfile(OTHER_ACCOUNT, FIRST, null, cache.generation(OTHER_ACCOUNT));
  cache.flush();
}

const PRICES = new Map([["2026-05-18", new Dec("100")], ["2026-05-19", new Dec("101.25")], [
  "2026-05-20",
  new Dec("99.5"),
]]);
const RATES = new Map([["2026-05-18", new Dec("0.9")], ["2026-05-20", new Dec("0.91")]]);

function benchmark(directory: string) {
  new BenchmarkCache(directory).store(
    data(BENCHMARK, "EUR", "USD", PRICES, RATES, "2026-05-01", "2026-05-20", "Synthetic World ETF"),
  );
  new BenchmarkCache(directory, "gold.json").store(
    data(BENCHMARK, "EUR", "EUR", PRICES, new Map(), "2026-05-01", "2026-05-20", GOLD_NAME),
  );
  new BenchmarkCache(directory, "old.json").store(
    data(BENCHMARK, "EUR", "EUR", PRICES, new Map(), "2026-05-01", "2026-05-20"),
  );
}

/** The entries of the Java test, put in its order: the order of the file depends on it. */
function costs(): Map<string, Entry> {
  const entries = new Map<string, Entry>();
  for (let index = 10; index < 25; index++) {
    entries.set(`XX00000000${index}`, {
      ter: index % 4 === 0 ? null : new Dec(index % 10 === 0 ? "0.0005" : `0.00${index}`),
      fetched: plusDays("2026-05-20", -index),
    });
  }
  entries.set(BENCHMARK, { ter: new Dec("0.0022"), fetched: "2026-05-20" });
  entries.set(FIRST, { ter: new Dec("0.0000001"), fetched: "2026-05-20" });
  return entries;
}

Deno.test("CacheFixtureTest.testRecordedCacheEqualsWhatTheClassesWrite", () => {
  using temporary = new TempFolder();
  const time = new MutableClock(START);
  time.advanceSeconds(HOUR);
  const enrichment = temporary.newFolder();
  fill(new CompanyEnrichmentCache(enrichment, time.clock));
  assertSameFiles(filesOf(enrichment), recorded("enrichment"), "enrichment");

  const benchmarks = temporary.newFolder();
  benchmark(benchmarks);
  assertSameFiles(filesOf(benchmarks), recorded("benchmark"), "benchmark");

  const leader = temporary.newFolder();
  new BenchmarkLeaderCache(leader).store({
    isin: BENCHMARK,
    leader: { name: "Company A", share: new Dec("0.048") },
    fetched: "2026-07-20",
  });
  assertSameFiles(filesOf(leader), recorded("leader"), "leader");
  const empty = temporary.newFolder();
  new BenchmarkLeaderCache(empty).store({ isin: BENCHMARK, leader: null, fetched: "2026-07-21" });
  assertSameFiles(filesOf(empty), recorded("leader-empty"), "leader-empty");

  const costFolder = temporary.newFolder();
  new FundCostCache(costFolder).store(costs());
  assertSameFiles(filesOf(costFolder), recorded("costs"), "costs");

  // the files are private to the user, like the Java classes make them
  if (Deno.build.os !== "windows") {
    for (const folder of [enrichment, benchmarks, leader, empty, costFolder]) {
      for (const name of filesOf(folder).keys()) assertEquals(Deno.statSync(`${folder}/${name}`).mode! & 0o777, 0o600);
    }
  }
});

Deno.test("cache compat: the enrichment cache reads the files that Java wrote and writes them back unchanged", () => {
  using temporary = new TempFolder();
  const directory = directoryOf(temporary, "enrichment");
  const files = recorded("enrichment");
  // an hour after the Java cache wrote them, as after a restart
  const time = new MutableClock(START);
  time.advanceSeconds(HOUR);
  const restarted = new CompanyEnrichmentCache(directory, time.clock);
  restarted.configure(POLICY, null);
  assertEquals(restarted.register(FIRST), {
    value: registerRecord(FIRST, "SYNTHETICLEI00000001", "HK", "KY", START),
    retrievedAt: START,
  });
  assertEquals(restarted.register(SECOND)!.value, registerRecord(SECOND, "SYNTHETICLEI00000002", null, null, HALF));
  assertEquals(restarted.register(THIRD), { value: null, retrievedAt: "2026-01-01T13:00:00Z" });
  const profile = restarted.profile(ACCOUNT, FIRST)!.value!;
  assertEquals(profile.sector, SECTOR);
  assertEquals(profile.industry, "Invented industry");
  assertDec(profile.marketCapMillions, "12.25");
  const bare = restarted.profile(ACCOUNT, SECOND)!;
  assertEquals(bare, { value: companyProfile(SECOND, null, null, null, null, null, HALF), retrievedAt: HALF });
  assertEquals(restarted.profile(ACCOUNT, THIRD)!.value, null);
  const first = restarted.revenue(ACCOUNT, FIRST)!.value!;
  assertEquals(first.shares.map((s) => `${s.member.kind}:${s.member.code}`), ["COUNTRY:US", "REGION:R10"]);
  assertDec(first.reportedSum, "90");
  const second = restarted.revenue(ACCOUNT, SECOND)!.value!;
  assertDec(second.shares.reduce((sum, s) => sum.plus(s.percent), new Dec(0)), "100");
  assertEquals(restarted.revenue(ACCOUNT, THIRD)!.value, null);
  // the second account has its own file
  restarted.configure(OTHER_POLICY, null);
  assertEquals(restarted.profile(OTHER_ACCOUNT, FIRST)!.value, null);

  // nothing is written where nothing changed
  restarted.flush();
  assertSameFiles(filesOf(directory), files, "unchanged");
  // the same answers put again are written as the Java cache wrote them
  restarted.putRegister(FIRST, restarted.register(FIRST)!.value);
  restarted.putRegister(SECOND, restarted.register(SECOND)!.value);
  restarted.putRegister(THIRD, null);
  const generation = restarted.generation(ACCOUNT);
  for (const isin of [FIRST, SECOND, THIRD]) {
    restarted.putProfile(ACCOUNT, isin, restarted.profile(ACCOUNT, isin)!.value, generation);
    restarted.putRevenue(ACCOUNT, isin, restarted.revenue(ACCOUNT, isin)!.value, generation);
  }
  restarted.putProfile(OTHER_ACCOUNT, FIRST, null, restarted.generation(OTHER_ACCOUNT));
  restarted.flush();
  assertSameFiles(filesOf(directory), files, "written back");
});

Deno.test("cache compat: the enrichment cache of another account does not read the file of an account", () => {
  using temporary = new TempFolder();
  const directory = directoryOf(temporary, "enrichment");
  const time = new MutableClock(START);
  time.advanceSeconds(HOUR);
  const cache = new CompanyEnrichmentCache(directory, time.clock);
  const stranger = providerAccount("synthetic", "stranger");
  cache.configure(compositionPersistencePolicy(stranger, "PERMITTED", null), null);
  assertEquals(cache.profile(stranger, FIRST), null);
  assertEquals(cache.revenue(stranger, FIRST), null);
  // the files are named by account, so those of the account are untouched
  assertSameFiles(filesOf(directory), recorded("enrichment"), "untouched");
});

Deno.test("cache compat: the benchmark cache reads the files that Java wrote and writes them back unchanged", () => {
  using temporary = new TempFolder();
  const directory = directoryOf(temporary, "benchmark");
  const files = recorded("benchmark");
  const world = new BenchmarkCache(directory).load(BENCHMARK, "EUR")!;
  assertEquals(world.name, "Synthetic World ETF");
  assertEquals(world.priceCurrency, "USD");
  assertEquals([...world.prices.keys()], ["2026-05-18", "2026-05-19", "2026-05-20"]);
  assertDec(world.rates.get("2026-05-20"), "0.91");
  assertEquals(world.fullFetch, "2026-05-01");
  assertEquals(new BenchmarkCache(directory, "gold.json").load(BENCHMARK, "EUR")!.name, GOLD_NAME);
  assertEquals(new BenchmarkCache(directory, "old.json").load(BENCHMARK, "EUR")!.name, null);
  for (const name of ["benchmark.json", "gold.json", "old.json"]) {
    const cache = new BenchmarkCache(directory, name);
    cache.store(cache.load(BENCHMARK, "EUR")!);
  }
  assertSameFiles(filesOf(directory), files, "benchmark");
  // another currency discards the file
  assertEquals(new BenchmarkCache(directory).load(BENCHMARK, "USD"), null);
  assertNotEquals([...filesOf(directory).keys()], [...files.keys()]);
});

Deno.test("cache compat: the leader and fund cost caches read the files that Java wrote and write them back unchanged", () => {
  using temporary = new TempFolder();
  const leader = directoryOf(temporary, "leader");
  const read = new BenchmarkLeaderCache(leader).load()!;
  assertEquals(read.leader!.name, "Company A");
  assertDec(read.leader!.share, "0.048");
  assertEquals(read.fetched, "2026-07-20");
  new BenchmarkLeaderCache(leader).store(read);
  assertSameFiles(filesOf(leader), recorded("leader"), "leader");
  const empty = directoryOf(temporary, "leader-empty");
  assertEquals(new BenchmarkLeaderCache(empty).load(), { isin: BENCHMARK, leader: null, fetched: "2026-07-21" });

  const folder = directoryOf(temporary, "costs");
  const cache = new FundCostCache(folder);
  const loaded = cache.load();
  assertEquals(loaded.size, 17);
  assertDec(loaded.get(FIRST)!.ter, "0.0000001");
  assertEquals(loaded.get("XX0000000016")!.ter, null);
  // the order of the file is that of the Java map, which the loaded map keeps
  cache.store(loaded);
  assertSameFiles(filesOf(folder), recorded("costs"), "costs");
});
