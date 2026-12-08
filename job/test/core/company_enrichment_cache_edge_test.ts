// Tests of the company enrichment cache that Java does not have: files that are refused, disk failures, retention at
// load and the arguments that are rejected. The files are made by hand with the stream classes that the cache uses.
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import { companyProfile } from "../../src/core/company_profile.ts";
import { providerAccount } from "../../src/core/composition.ts";
import { digest } from "../../src/core/composition_cache_codec.ts";
import { compositionPersistencePolicy } from "../../src/core/composition_persistence_policy.ts";
import { DataOut } from "../../src/core/data_stream.ts";
import { registerRecord } from "../../src/core/register_record.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";
import { DAY, MutableClock } from "../support/mutable_clock.ts";

const START = "2026-01-01T12:00:00Z";
const ACCOUNT = providerAccount("synthetic", "local");
const ISIN = "KY0000000001";
const OTHER = "XX0000000002";
const POLICY = compositionPersistencePolicy(ACCOUNT, "PERMITTED", null);

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** The name of the file of a kind of data of an account. */
function fileName(kind: string): string {
  const key = `${ACCOUNT.providerId.length}:${ACCOUNT.providerId}${ACCOUNT.accountId}`;
  return `${kind}-${hex(digest(new TextEncoder().encode(key)))}.companies`;
}

/** A record: what the writer gives, then the digest of it. */
function sealed(write: (out: DataOut) => void): Uint8Array {
  const out = new DataOut();
  write(out);
  const body = out.bytes();
  const all = new DataOut();
  all.raw(body);
  all.raw(digest(body));
  return all.bytes();
}

const header = (out: DataOut, name: string, account = ACCOUNT, version = 1) => {
  out.int(version);
  out.utf(name);
  out.utf(account.providerId);
  out.utf(account.accountId);
};

/** A profile file with one entry whose parts the test chooses; `body` writes what follows the entry's ISIN. */
const profiles = (entry: (out: DataOut) => void, name = "profiles") =>
  sealed((out) => {
    header(out, name);
    entry(out);
  });

const one = (isin: string, retrieved: string, value: ((out: DataOut) => void) | null) => (out: DataOut) => {
  out.int(1);
  out.utf(isin);
  out.utf(retrieved);
  out.boolean(value != null);
  value?.(out);
};

const noText = (out: DataOut) => {
  for (let i = 0; i < 5; i++) out.boolean(false);
};

/** Puts the files in a directory, reads with a new cache and says whether the file was refused (dropped). */
function refused(files: Record<string, Uint8Array>, probe: (cache: CompanyEnrichmentCache) => unknown): boolean {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  for (const [name, bytes] of Object.entries(files)) Deno.writeFileSync(`${directory}/${name}`, bytes);
  const cache = new CompanyEnrichmentCache(directory, new MutableClock(START).clock);
  cache.configure(POLICY, null);
  const answer = probe(cache);
  assertEquals(answer, null);
  return Object.keys(files).every((name) => !exists(`${directory}/${name}`));
}

Deno.test("cache edge: a profile file that is cut, changed or of another kind is dropped and read as empty", () => {
  const name = fileName("profiles");
  const probe = (cache: CompanyEnrichmentCache) => cache.profile(ACCOUNT, ISIN);
  const valid = profiles(one(ISIN, START, noText));
  assertEquals(refused({ [name]: valid.slice(0, 10) }, probe), true);
  const broken = valid.slice();
  broken[broken.length - 1] ^= 1;
  assertEquals(refused({ [name]: broken }, probe), true);
  assertEquals(
    refused({ [name]: sealed((out) => (header(out, "profiles", ACCOUNT, 2), one(ISIN, START, noText)(out))) }, probe),
    true,
  );
  assertEquals(refused({ [name]: profiles(one(ISIN, START, noText), "revenue") }, probe), true);
  assertEquals(
    refused(
      { [name]: sealed((out) => (header(out, "profiles", providerAccount("synthetic", "other")), out.int(0))) },
      probe,
    ),
    true,
  );
  assertEquals(refused({ [name]: sealed((out) => (header(out, "profiles"), out.int(200001))) }, probe), true);
  assertEquals(refused({ [name]: sealed((out) => (header(out, "profiles"), out.int(-1))) }, probe), true);
  // an ISIN twice, bytes after the last entry, a time that is none, a capitalization that is no number
  const twice = (out: DataOut) => {
    out.int(2);
    for (let i = 0; i < 2; i++) (out.utf(ISIN), out.utf(START), out.boolean(false));
  };
  assertEquals(refused({ [name]: profiles(twice) }, probe), true);
  assertEquals(refused({ [name]: profiles((out) => (one(ISIN, START, null)(out), out.boolean(true))) }, probe), true);
  assertEquals(refused({ [name]: profiles(one(ISIN, "yesterday", null)) }, probe), true);
  const capitalization = (out: DataOut) => {
    for (let i = 0; i < 4; i++) out.boolean(false);
    out.boolean(true);
    out.utf("abc");
  };
  assertEquals(refused({ [name]: profiles(one(ISIN, START, capitalization)) }, probe), true);
  // a text beyond the limit, and a text that is cut
  assertEquals(refused({ [name]: sealed((out) => (header(out, "profiles"), out.utf("x".repeat(2000)))) }, probe), true);
  assertEquals(refused({ [name]: sealed((out) => (out.int(1), out.raw(Uint8Array.of(0, 9, 65)))) }, probe), true);
});

Deno.test("cache edge: a revenue file with a date, a member or a share that is none is dropped", () => {
  const name = fileName("revenue");
  const probe = (cache: CompanyEnrichmentCache) => cache.revenue(ACCOUNT, ISIN);
  const split = (period: string, member: string, percent: string) => (out: DataOut) => {
    out.utf(period);
    out.utf("100");
    out.int(1);
    out.utf(member);
    out.utf(percent);
  };
  assertEquals(
    refused({
      [name]: sealed((
        out,
      ) => (header(out, "revenue"), one(ISIN, START, split("2025-06-30", "country:US", "100"))(out))),
    }, (cache) => {
      assert(cache.revenue(ACCOUNT, ISIN)!.value != null);
      return null;
    }),
    false,
  );
  for (
    const bad of [["2025-13-45", "country:US", "100"], ["2025-06-30", "nonsense", "100"], [
      "2025-06-30",
      "country:US",
      "abc",
    ]]
  ) {
    const file = sealed((out) => (header(out, "revenue"), one(ISIN, START, split(bad[0], bad[1], bad[2]))(out)));
    assertEquals(refused({ [name]: file }, probe), true);
  }
});

Deno.test("cache edge: a register file that is refused is dropped and read as empty", () => {
  const probe = (cache: CompanyEnrichmentCache) => cache.register(ISIN);
  const register = (write: (out: DataOut) => void, name = "register") =>
    sealed((out) => {
      out.int(1);
      out.utf(name);
      write(out);
    });
  const entry = (lei: string) => (out: DataOut) => {
    out.int(1);
    out.utf(ISIN);
    out.utf(START);
    out.boolean(true);
    out.utf(lei);
    out.boolean(false);
    out.boolean(false);
  };
  assertEquals(refused({ "register.companies": register(entry("SYNTHETICLEI00000001"), "profiles") }, probe), true);
  // a LEI that is none
  assertEquals(refused({ "register.companies": register(entry("short")) }, probe), true);
  const twice = (out: DataOut) => {
    out.int(2);
    for (let i = 0; i < 2; i++) (out.utf(ISIN), out.utf(START), out.boolean(false));
  };
  assertEquals(refused({ "register.companies": register(twice) }, probe), true);
  assertEquals(refused({ "register.companies": register((out) => (out.int(0), out.boolean(true))) }, probe), true);
  assertEquals(
    refused({ "register.companies": register((out) => (out.int(1), out.utf(ISIN), out.utf("later"))) }, probe),
    true,
  );
});

Deno.test("cache edge: repeating the configuration changes nothing, a changed one starts a new generation", () => {
  const cache = new CompanyEnrichmentCache(null, new MutableClock(START).clock);
  assertEquals(cache.generation(ACCOUNT), 0);
  cache.configure(POLICY, null);
  cache.configure(POLICY, null);
  assertEquals(cache.generation(ACCOUNT), 1);
  cache.configure(POLICY, true);
  assertEquals(cache.generation(ACCOUNT), 2);
  cache.configure(compositionPersistencePolicy(ACCOUNT, "PERMITTED", DAY), true);
  assertEquals(cache.generation(ACCOUNT), 3);
});

Deno.test("cache edge: an answer for another ISIN is rejected", () => {
  const cache = new CompanyEnrichmentCache(null, new MutableClock(START).clock);
  assertThrows(
    () => cache.putProfile(ACCOUNT, OTHER, companyProfile(ISIN, null, null, null, null, null, START), 0),
    RangeError,
  );
  assertThrows(
    () => cache.putRegister(OTHER, registerRecord(ISIN, "SYNTHETICLEI00000001", null, null, START)),
    RangeError,
  );
  assertThrows(() => cache.putRevenue(ACCOUNT, OTHER, { isin: ISIN } as never, 0), RangeError);
});

Deno.test("cache edge: stored entries that the retention has outdated are dropped at load and the file is rewritten", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const time = new MutableClock(START);
  const first = new CompanyEnrichmentCache(directory, time.clock);
  first.configure(POLICY, null);
  first.putProfile(ACCOUNT, ISIN, companyProfile(ISIN, "US", null, null, null, null, START), first.generation(ACCOUNT));
  first.flush();
  const name = fileName("profiles");
  const stored = Deno.readFileSync(`${directory}/${name}`);

  time.advanceSeconds(2 * DAY);
  const restarted = new CompanyEnrichmentCache(directory, time.clock);
  restarted.configure(compositionPersistencePolicy(ACCOUNT, "PERMITTED", DAY), null);
  assertEquals(restarted.profile(ACCOUNT, ISIN), null);
  restarted.flush();
  assert(Deno.readFileSync(`${directory}/${name}`).length < stored.length);
  // an entry from the future is outdated as well
  const future = new CompanyEnrichmentCache(directory, new MutableClock("2025-01-01T00:00:00Z").clock);
  future.configure(POLICY, null);
  assertEquals(future.profile(ACCOUNT, ISIN), null);
});

Deno.test("cache edge: preload reads the stored register once", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const time = new MutableClock(START);
  const first = new CompanyEnrichmentCache(directory, time.clock);
  first.putRegister(ISIN, registerRecord(ISIN, "SYNTHETICLEI00000001", "HK", null, START));
  first.flush();
  const second = new CompanyEnrichmentCache(directory, time.clock);
  second.preload();
  Deno.removeSync(`${directory}/register.companies`);
  assertEquals(second.register(ISIN)!.value!.headquartersCountry, "HK");
});

Deno.test("cache edge: a missing directory makes the cache memory-only after the first failed write", () => {
  using temporary = new TempFolder();
  const directory = `${temporary.root}/absent`;
  const time = new MutableClock(START);
  const cache = new CompanyEnrichmentCache(directory, time.clock);
  cache.configure(POLICY, null);
  assertEquals(cache.register(ISIN), null);
  cache.putRegister(ISIN, null);
  cache.flush();
  // the answer stays in the session; nothing is tried again, also when the directory appears
  Deno.mkdirSync(directory);
  cache.putRegister(OTHER, null);
  cache.flush();
  assertEquals([...Deno.readDirSync(directory)].length, 0);
  assert(cache.register(OTHER) != null);
  // a withdrawal without a directory has nothing to delete
  const another = new CompanyEnrichmentCache(`${temporary.root}/gone`, time.clock);
  another.configure(POLICY, null);
  another.configure(POLICY, false);
  assertEquals(another.generation(ACCOUNT), 2);
});

Deno.test("cache edge: a directory that is a link is not used", () => {
  if (Deno.build.os === "windows") return;
  using temporary = new TempFolder();
  const real = temporary.newFolder();
  const link = `${temporary.root}/link`;
  Deno.symlinkSync(real, link);
  const cache = new CompanyEnrichmentCache(link, new MutableClock(START).clock);
  cache.configure(POLICY, null);
  cache.putRegister(ISIN, null);
  cache.flush();
  assertEquals([...Deno.readDirSync(real)].length, 0);
  // the withdrawal cannot delete there either, and the cache stays usable in memory
  cache.configure(POLICY, false);
  assert(cache.register(ISIN) != null);
});

Deno.test("cache edge: a file that is a directory is neither read nor deleted, and the cache turns memory-only", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  Deno.mkdirSync(`${directory}/register.companies`);
  const cache = new CompanyEnrichmentCache(directory, new MutableClock(START).clock);
  assertEquals(cache.register(ISIN), null);
  cache.putRegister(ISIN, null);
  cache.flush();
  assert(exists(`${directory}/register.companies`));
  assert(cache.register(ISIN) != null);

  // a withdrawal that cannot delete the profile file does the same
  const other = temporary.newFolder();
  const withdrawing = new CompanyEnrichmentCache(other, new MutableClock(START).clock);
  withdrawing.configure(POLICY, null);
  Deno.mkdirSync(`${other}/${fileName("profiles")}`);
  withdrawing.configure(POLICY, false);
  withdrawing.putRegister(ISIN, null);
  withdrawing.flush();
  assertFalse(exists(`${other}/register.companies`));
});

Deno.test("cache edge: a failing publication leaves no staging file", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const cache = new CompanyEnrichmentCache(directory, new MutableClock(START).clock);
  cache.configure(POLICY, null);
  Deno.mkdirSync(`${directory}/${fileName("revenue")}`);
  cache.putRevenue(ACCOUNT, ISIN, null, cache.generation(ACCOUNT));
  cache.flush();
  assertEquals([...Deno.readDirSync(directory)].map((entry) => entry.name), [fileName("revenue")]);
});

Deno.test("cache edge: an answer that cannot be encoded turns the cache memory-only", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const cache = new CompanyEnrichmentCache(directory, new MutableClock(START).clock);
  cache.configure(POLICY, null);
  const sector = "s".repeat(2000);
  cache.putProfile(
    ACCOUNT,
    ISIN,
    companyProfile(ISIN, null, null, sector, null, null, START),
    cache.generation(ACCOUNT),
  );
  cache.flush();
  assertEquals([...Deno.readDirSync(directory)].length, 0);
  assertEquals(cache.profile(ACCOUNT, ISIN)!.value!.sector, sector);
});

Deno.test("cache edge: more entries than a file may hold are not written", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const cache = new CompanyEnrichmentCache(directory, new MutableClock(START).clock);
  for (let index = 0; index <= 200000; index++) cache.putRegister(`XX${index}`, null);
  cache.flush();
  assertEquals([...Deno.readDirSync(directory)].length, 0);
});
