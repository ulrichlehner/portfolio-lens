// Port of CompanyEnrichmentCacheTest: the cache of register records, provider profiles and revenue splits in a private
// directory, with the clock under the control of the test. Identifiers and values are invented.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import { companyProfile } from "../../src/core/company_profile.ts";
import { providerAccount } from "../../src/core/composition.ts";
import { compositionPersistencePolicy, type Permission } from "../../src/core/composition_persistence_policy.ts";
import { Dec } from "../../src/core/decimal.ts";
import { registerRecord } from "../../src/core/register_record.ts";
import { revenueSplitOf } from "../../src/core/revenue_split.ts";
import { assertDec } from "../support/decimal.ts";
import { DAY, MutableClock } from "../support/mutable_clock.ts";
import { TempFolder } from "../support/temp_folder.ts";

const START = "2026-01-01T12:00:00Z";
const ACCOUNT = providerAccount("synthetic", "local");
const ISIN = "KY0000000001";
const OTHER = "XX0000000002";

const clock = () => new MutableClock(START);

const policy = (permission: Permission, ageSeconds: number | null) =>
  compositionPersistencePolicy(ACCOUNT, permission, ageSeconds);

const profile = (clock: MutableClock, isin: string) =>
  companyProfile(isin, "US", "USD", "Invented sector", null, new Dec("12.25"), clock.instant());

const register = (clock: MutableClock, isin: string) =>
  registerRecord(isin, "SYNTHETICLEI00000001", "HK", "KY", clock.instant());

/** The number of files of the directory whose name starts with the prefix. */
function files(directory: string, prefix: string): number {
  return [...Deno.readDirSync(directory)].filter((entry) => entry.name.startsWith(prefix)).length;
}

const revenue = (clock: MutableClock, isin: string) =>
  revenueSplitOf(isin, "2025-06-30", [
    { label: "United States", member: "country_US", percentage: new Dec("54") },
    { label: "Europe", member: "srt_EuropeMember", percentage: new Dec("36") },
  ], clock.instant())!;

Deno.test("CompanyEnrichmentCacheTest.testRegisterAndPermittedProfilesRoundTripIncludingNotFound", () => {
  using temporary = new TempFolder();
  const path = temporary.newFolder();
  const time = clock();
  const cache = new CompanyEnrichmentCache(path, time.clock);
  cache.configure(policy("PERMITTED", null), null);
  cache.putRegister(ISIN, register(time, ISIN));
  cache.putRegister(OTHER, null);
  cache.putProfile(ACCOUNT, ISIN, profile(time, ISIN), cache.generation(ACCOUNT));
  cache.putProfile(ACCOUNT, OTHER, null, cache.generation(ACCOUNT));
  cache.flush();
  assertEquals(files(path, "register"), 1);
  assertEquals(files(path, "profiles-"), 1);

  time.advanceSeconds(3600);
  const restarted = new CompanyEnrichmentCache(path, time.clock);
  restarted.configure(policy("PERMITTED", null), null);
  assertEquals(restarted.register(ISIN)!.value, {
    isin: ISIN,
    lei: "SYNTHETICLEI00000001",
    headquartersCountry: "HK",
    legalCountry: "KY",
    retrievedAt: START,
  });
  assertEquals(restarted.register(OTHER)!.retrievedAt, START);
  assertEquals(restarted.register(OTHER)!.value, null);
  const stored = restarted.profile(ACCOUNT, ISIN)!.value!;
  assertEquals(stored.country, "US");
  assertDec(stored.marketCapMillions, "12.25");
  assertEquals(stored.industry, null);
  assertEquals(restarted.profile(ACCOUNT, OTHER)!.value, null);
});

Deno.test("CompanyEnrichmentCacheTest.testUnverifiedProfilesStayInMemoryWhileRegisterIsStored", () => {
  using temporary = new TempFolder();
  const path = temporary.newFolder();
  const time = clock();
  const cache = new CompanyEnrichmentCache(path, time.clock);
  cache.configure(policy("UNVERIFIED", null), true);
  cache.putRegister(ISIN, register(time, ISIN));
  cache.putProfile(ACCOUNT, ISIN, profile(time, ISIN), cache.generation(ACCOUNT));
  cache.flush();
  assert(cache.profile(ACCOUNT, ISIN) != null);
  assertEquals(files(path, "register"), 1);
  assertEquals(files(path, "profiles-"), 0);

  const restarted = new CompanyEnrichmentCache(path, time.clock);
  restarted.configure(policy("UNVERIFIED", null), true);
  assert(restarted.register(ISIN) != null);
  assertEquals(restarted.profile(ACCOUNT, ISIN), null);
});

Deno.test("CompanyEnrichmentCacheTest.testWithdrawalDeletesProfilesKeepsRegisterAndStaleRequestsCannotStore", () => {
  using temporary = new TempFolder();
  const path = temporary.newFolder();
  const time = clock();
  const cache = new CompanyEnrichmentCache(path, time.clock);
  cache.configure(policy("PERMITTED", null), null);
  cache.putRegister(ISIN, register(time, ISIN));
  cache.putProfile(ACCOUNT, ISIN, profile(time, ISIN), cache.generation(ACCOUNT));
  cache.flush();
  assertEquals(files(path, "profiles-"), 1);

  // A request started before the withdrawal answers afterwards.
  const stale = cache.generation(ACCOUNT);
  cache.configure(policy("PERMITTED", null), false);
  assertEquals(files(path, "profiles-"), 0);
  assertEquals(files(path, "register"), 1);
  // The session keeps its profiles in memory.
  assert(cache.profile(ACCOUNT, ISIN) != null);

  cache.configure(policy("PERMITTED", null), null);
  cache.putProfile(ACCOUNT, OTHER, profile(time, OTHER), stale);
  cache.flush();
  // Neither the late answer nor the session-only profile reach the disk.
  const restarted = new CompanyEnrichmentCache(path, time.clock);
  restarted.configure(policy("PERMITTED", null), null);
  assertEquals(restarted.profile(ACCOUNT, ISIN), null);
  assertEquals(restarted.profile(ACCOUNT, OTHER), null);
  assert(restarted.register(ISIN) != null);

  cache.putProfile(ACCOUNT, OTHER, profile(time, OTHER), cache.generation(ACCOUNT));
  cache.flush();
  const again = new CompanyEnrichmentCache(path, time.clock);
  again.configure(policy("PERMITTED", null), null);
  assert(again.profile(ACCOUNT, OTHER) != null);
  assertFalse(again.profile(ACCOUNT, ISIN) != null);
});

Deno.test("CompanyEnrichmentCacheTest.testMaximumAgeExpiresProfilesAndCorruptFilesAreDropped", () => {
  using temporary = new TempFolder();
  const path = temporary.newFolder();
  const time = clock();
  const cache = new CompanyEnrichmentCache(path, time.clock);
  cache.configure(policy("PERMITTED", DAY), null);
  cache.putProfile(ACCOUNT, ISIN, profile(time, ISIN), cache.generation(ACCOUNT));
  cache.putRegister(ISIN, register(time, ISIN));
  cache.flush();
  time.advanceSeconds(2 * DAY);
  assertEquals(cache.profile(ACCOUNT, ISIN), null);

  const file = [...Deno.readDirSync(path)].find((entry) => entry.name.startsWith("register"))!.name;
  const bytes = Deno.readFileSync(`${path}/${file}`);
  bytes[8] ^= 1;
  Deno.writeFileSync(`${path}/${file}`, bytes);
  const restarted = new CompanyEnrichmentCache(path, time.clock);
  assertEquals(restarted.register(ISIN), null);
  assertEquals(files(path, "register"), 0);
});

Deno.test("CompanyEnrichmentCacheTest.testWithoutDirectoryEverythingStaysInMemory", () => {
  const time = clock();
  const cache = new CompanyEnrichmentCache(null, time.clock);
  cache.configure(policy("PERMITTED", null), null);
  cache.putRegister(ISIN, register(time, ISIN));
  cache.putProfile(ACCOUNT, ISIN, profile(time, ISIN), cache.generation(ACCOUNT));
  cache.flush();
  assert(cache.register(ISIN) != null);
  assert(cache.profile(ACCOUNT, ISIN) != null);
});

Deno.test("CompanyEnrichmentCacheTest.testRevenueRoundTripWithdrawalAndSessionOnly", () => {
  using temporary = new TempFolder();
  const path = temporary.newFolder();
  const time = clock();
  const cache = new CompanyEnrichmentCache(path, time.clock);
  cache.configure(policy("PERMITTED", null), null);
  cache.putRevenue(ACCOUNT, ISIN, revenue(time, ISIN), cache.generation(ACCOUNT));
  cache.putRevenue(ACCOUNT, OTHER, null, cache.generation(ACCOUNT));
  cache.flush();
  assertEquals(files(path, "revenue-"), 1);

  const restarted = new CompanyEnrichmentCache(path, time.clock);
  restarted.configure(policy("PERMITTED", null), null);
  assertEquals(restarted.revenue(ACCOUNT, ISIN)!.value, revenue(time, ISIN));
  assertEquals(restarted.revenue(ACCOUNT, OTHER)!.value, null);
  assertEquals(restarted.profile(ACCOUNT, ISIN), null);

  // Withdrawing storage deletes the file; a late answer and the session copy stay in memory.
  const stale = cache.generation(ACCOUNT);
  cache.configure(policy("PERMITTED", null), false);
  assertEquals(files(path, "revenue-"), 0);
  assert(cache.revenue(ACCOUNT, ISIN) != null);
  cache.configure(policy("PERMITTED", null), null);
  cache.putRevenue(ACCOUNT, "XX0000000099", null, stale);
  cache.flush();
  const again = new CompanyEnrichmentCache(path, time.clock);
  again.configure(policy("PERMITTED", null), null);
  assertEquals(again.revenue(ACCOUNT, ISIN), null);
  assertEquals(again.revenue(ACCOUNT, "XX0000000099"), null);

  // Unverified storage without preference keeps splits for the session only.
  const memory = new CompanyEnrichmentCache(path, time.clock);
  memory.configure(policy("UNVERIFIED", null), null);
  memory.putRevenue(ACCOUNT, ISIN, revenue(time, ISIN), memory.generation(ACCOUNT));
  memory.flush();
  assertEquals(files(path, "revenue-"), 0);
  assert(memory.revenue(ACCOUNT, ISIN) != null);
});

Deno.test("CompanyEnrichmentCacheTest.testRevenueFollowsMaximumAge", () => {
  using temporary = new TempFolder();
  const time = clock();
  const cache = new CompanyEnrichmentCache(temporary.newFolder(), time.clock);
  cache.configure(policy("PERMITTED", 10 * DAY), null);
  cache.putRevenue(ACCOUNT, ISIN, revenue(time, ISIN), cache.generation(ACCOUNT));
  time.advanceSeconds(11 * DAY);
  assertEquals(cache.revenue(ACCOUNT, ISIN), null);
});
