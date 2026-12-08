// Port of CompositionStoreTest: the session and the versioned (disk) store on invented compositions in temporary
// folders. Differences from the Java test, all in how time and threads are modelled:
// - The clock stops at milliseconds, so the boundaries that Java probes one nanosecond away are probed one millisecond
//   away.
// - Java's last test starts two threads to show that a withdrawal waits for a commit. The store of the job has no
//   threads and every call runs to its end, so the test runs the commit and then the withdrawal.
import { assert, assertEquals, assertFalse, assertNotEquals, assertStrictEquals, assertThrows } from "@std/assert";
import {
  type CompositionResult,
  type Constituent,
  type FundComposition,
  type ProviderAccount,
  providerAccount,
} from "../../src/core/composition.ts";
import {
  decode,
  decodeEvidence,
  digest,
  encode,
  encodeEvidence,
  validate,
} from "../../src/core/composition_cache_codec.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { compositionPersistencePolicy, type Permission } from "../../src/core/composition_persistence_policy.ts";
import type { CompositionStore, Snapshot } from "../../src/core/composition_store.ts";
import { CATEGORIES, identifierKey, instrumentKey } from "../../src/core/look_through_result.ts";
import { Dec } from "../../src/core/decimal.ts";
import type { HeldInstrument } from "../../src/core/held_instrument.ts";
import {
  identifier,
  type InstrumentEvidence,
  instrumentEvidence,
  provenance as provenanceOf,
} from "../../src/core/instrument_evidence.ts";
import type { AssetType } from "../../src/core/instrument_kind.ts";
import { resolve } from "../../src/core/instrument_resolver.ts";
import { calculate as calculateLookThrough } from "../../src/core/look_through_engine.ts";
import { money } from "../../src/core/money.ts";
import { SecuritiesValuation } from "../../src/core/securities_valuation.ts";
import { SessionCompositionStore } from "../../src/core/session_composition_store.ts";
import { IoError } from "../../src/http/io_error.ts";
import {
  defaultFileOperations,
  type FileOperations,
  VersionedCompositionStore,
} from "../../src/core/versioned_composition_store.ts";
import { DAY, HOUR, MutableClock } from "../support/mutable_clock.ts";
import { assertDec } from "../support/decimal.ts";
import { countFiles, exists, TempFolder } from "../support/temp_folder.ts";

const START = "2026-01-01T12:00:00Z";
const ACCOUNT = providerAccount("synthetic", "local-test");
const instrument = (id: string): CompositionInstrument => ({
  label: `Synthetic ${id}`,
  identifiers: { "synthetic:id": id },
});
const FUND = instrument("fund");
const EQUITY = instrument("equity");

const policy = (account: ProviderAccount, permission: Permission, ageSeconds: number | null) =>
  compositionPersistencePolicy(account, permission, ageSeconds);
const permitted = () => policy(ACCOUNT, "PERMITTED", 2 * DAY);

function composition(account: ProviderAccount, fund: CompositionInstrument, weight: string): FundComposition {
  return {
    provenance: {
      source: account,
      fund,
      retrievedAt: START,
      providerRefreshedAt: "2026-01-01T11:50:00Z",
      holdingsEffectiveDate: null,
    },
    denominator: "TOTAL_FUND_NAV",
    exposureBasis: "PHYSICAL_HOLDINGS",
    completeness: "PARTIAL",
    constituents: [{ instrument: EQUITY, weight }],
  };
}

const received = (source: FundComposition): CompositionResult => ({
  status: "RECEIVED",
  composition: source,
  retryAfter: null,
});
const failed = (): CompositionResult => ({ status: "FAILED", composition: null, retryAfter: null });

function put(store: CompositionStore, source: FundComposition): Snapshot {
  const ticket = store.beginRefresh(source.provenance.source, source.provenance.fund);
  return store.complete(ticket, received(source));
}

/** The names of the records of the directory with an extension. */
function names(directory: string, extension: string): string[] {
  return [...Deno.readDirSync(directory)].map((e) => e.name).filter((n) => n.endsWith(extension)).sort();
}

function onlyRecord(directory: string): string {
  const records = names(directory, ".composition");
  assertEquals(records.length, 1);
  return `${directory}/${records[0]}`;
}

/** Evidence of the instrument with its classification and perhaps a company. */
function evidence(source: CompositionInstrument, type: AssetType, company: string | null): InstrumentEvidence {
  const provenance = provenanceOf(ACCOUNT, "synthetic-evidence", START);
  return instrumentEvidence(
    source.identifiers,
    { value: identifier("synthetic:id", source.identifiers["synthetic:id"]), provenance },
    { value: type, provenance },
    company == null ? null : { value: identifier("company", company), provenance },
  );
}

async function resolution(source: CompositionInstrument, type: AssetType, company: string | null) {
  return await resolve(source, [evidence(source, type, company)], () => {
    throw new Error("no lookup");
  }, () => false);
}

async function calculate(source: FundComposition) {
  const fund = await resolution(FUND, "FUND", null);
  const equity = await resolution(EQUITY, "EQUITY", "synthetic-company");
  const security: HeldInstrument = {
    uuid: "00000000-0000-0000-0000-000000000001",
    name: "Synthetic owned fund",
    currencyCode: "EUR",
    identifiers: {},
  };
  const valuation = new SecuritiesValuation(
    "2026-01-01",
    [{ security, shares: new Dec(1), value: money("EUR", 10000) }],
    [],
    money("EUR", 10000),
  );
  return calculateLookThrough(
    valuation,
    new Map([[security.uuid, fund]]),
    new Map([[instrumentKey(FUND), fund], [instrumentKey(EQUITY), equity]]),
    new Map([[identifierKey(fund.instrument!), source]]),
  );
}

/** Both kinds of store over the clock, closed at the end. */
function stores(clock: MutableClock, temporary: TempFolder): CompositionStore[] {
  return [new SessionCompositionStore(clock.clock), new VersionedCompositionStore(temporary.newFolder(), clock.clock)];
}

Deno.test("CompositionStoreTest.syntheticProviderProducesIdenticalValidationAndEngineResultsInBothModes", async () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const session = new SessionCompositionStore(clock.clock);
  const disk = new VersionedCompositionStore(path, clock.clock);
  try {
    for (const store of [session, disk]) {
      store.configure(permitted(), null);
      store.complete(store.beginRefresh(ACCOUNT, FUND), received(composition(ACCOUNT, FUND, "0.50000000001")));
    }
    const memory = session.read(ACCOUNT, FUND).usableComposition!;
    disk.close();
    const restarted = new VersionedCompositionStore(path, clock.clock);
    let persistent;
    try {
      restarted.configure(permitted(), null);
      persistent = restarted.read(ACCOUNT, FUND).usableComposition!;
    } finally {
      restarted.close();
    }
    assertEquals(persistent.rows, memory.rows);
    assertEquals(persistent.shortfall, memory.shortfall);
    const memoryResult = await calculate(memory.source);
    const diskResult = await calculate(persistent.source);
    for (const category of CATEGORIES) {
      assert(memoryResult.value(category).eq(diskResult.value(category)), category);
    }
    assertEquals(memoryResult.companies[0].identity, diskResult.companies[0].identity);
    assert(memoryResult.companies[0].indirect.eq(diskResult.companies[0].indirect));
    assertEquals(session.read(ACCOUNT, FUND).state, "SESSION_ONLY");
    assertEquals(disk.read(ACCOUNT, FUND).state, "CLOSED");
  } finally {
    session.close();
    disk.close();
  }
});

Deno.test("CompositionStoreTest.restartOfflineLoadsOriginalProvenanceAndNoSessionDataSurvives", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const source = composition(ACCOUNT, FUND, "0.8");
  const first = new VersionedCompositionStore(path, clock.clock);
  try {
    first.configure(permitted(), null);
    put(first, source);
  } finally {
    first.close();
  }
  clock.advanceSeconds(HOUR);
  const disk = new VersionedCompositionStore(path, clock.clock);
  const session = new SessionCompositionStore(clock.clock);
  try {
    disk.configure(permitted(), null);
    session.configure(permitted(), null);
    assertEquals(disk.read(ACCOUNT, FUND).usableComposition!.source, source);
    assertEquals(session.read(ACCOUNT, FUND).usableComposition, null);
    assertEquals(disk.read(ACCOUNT, FUND).latestAttempt, null);
    assertEquals(source.provenance.holdingsEffectiveDate, null);
  } finally {
    disk.close();
    session.close();
  }
});

Deno.test("CompositionStoreTest.providerWeightsWithoutDeclaredSemanticsArePersistedAndStayUnverified", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const good = composition(ACCOUNT, FUND, "0.8");
  // Like the provider: denominator and exposure basis are not declared.
  const undeclared: FundComposition = {
    ...good,
    denominator: "UNKNOWN",
    exposureBasis: "UNKNOWN",
    completeness: "UNKNOWN",
  };
  let store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    const result = put(store, undeclared);
    assertEquals(result.latestAttempt, "RECEIVED");
    assertFalse(result.usableComposition!.semanticsVerified);
    onlyRecord(path);
  } finally {
    store.close();
  }
  clock.advanceSeconds(HOUR);
  store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    const read = store.read(ACCOUNT, FUND).usableComposition!;
    assertEquals(read.source, undeclared);
    assertFalse(read.semanticsVerified);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.failedInvalidEmptyAndMismatchedRefreshesNeverReplaceGoodData", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  for (const store of stores(clock, temporary)) {
    try {
      store.configure(permitted(), null);
      const good = composition(ACCOUNT, FUND, "0.8");
      put(store, good);
      const invalid = composition(ACCOUNT, FUND, "-0.1");
      const empty: FundComposition = { ...good, constituents: [] };
      const wrong = composition(providerAccount("other", "test"), FUND, "1");
      for (
        const attempt of [
          failed(),
          received(invalid),
          received(empty),
          received(wrong),
          received(composition(ACCOUNT, instrument("different"), "1")),
        ]
      ) {
        const result = store.complete(store.beginRefresh(ACCOUNT, FUND), attempt);
        assertEquals(result.usableComposition!.source, good);
        assertEquals(result.latestAttempt, attempt.status === "FAILED" ? attempt.status : "MALFORMED_RESPONSE");
      }
    } finally {
      store.close();
    }
  }
});

Deno.test("CompositionStoreTest.validatedReplacementIsAtomicAndLeavesNoStagingFiles", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    put(store, composition(ACCOUNT, FUND, "0.5"));
    const file = onlyRecord(path);
    const old = Deno.readFileSync(file);
    put(store, composition(ACCOUNT, FUND, "0.8"));
    assertEquals(countFiles(path), 1);
    assertNotEquals(old, Deno.readFileSync(file));
    assertEquals(decode(Deno.readFileSync(file)), composition(ACCOUNT, FUND, "0.8"));
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.interruptedStagingIsRemovedWithoutReplacingLastCommittedSnapshot", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const source = composition(ACCOUNT, FUND, "0.8");
  let store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    put(store, source);
  } finally {
    store.close();
  }
  const committed = onlyRecord(path);
  const bytes = Deno.readFileSync(committed);
  const staging = `${path}/${
    committed.substring(path.length + 1, path.length + 66)
  }00000000-0000-0000-0000-000000000000.pending`;
  Deno.writeFileSync(staging, bytes.slice(0, Math.floor(bytes.length / 2)));
  store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    assertEquals(store.read(ACCOUNT, FUND).usableComposition!.source, source);
    assertEquals(Deno.readFileSync(committed), bytes);
    assertFalse(exists(staging));
    assertEquals(countFiles(path), 1);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.portableStoreWorksWithoutSecureDirectoryStreamsOrPosixPermissions", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  let listed = false;
  let permissionsChecked = false;
  const portable: FileOperations = {
    ...defaultFileOperations,
    list(directory) {
      listed = true;
      return defaultFileOperations.list(directory);
    },
    supportsPosix() {
      permissionsChecked = true;
      return false;
    },
  };
  const other = providerAccount("synthetic-other", "local-test");
  const unrelated = `${path}/unrelated.txt`;
  Deno.writeTextFileSync(unrelated, "Synthetic unrelated file");
  const source = composition(ACCOUNT, FUND, "0.8");
  const store = new VersionedCompositionStore(path, clock.clock, portable);
  try {
    store.configure(permitted(), null);
    store.configure(policy(other, "PERMITTED", null), null);
    assertEquals(put(store, source).state, "PERSISTENT");
    put(store, composition(other, FUND, "0.5"));
    assert(listed);
    assert(permissionsChecked);
    assertEquals(countFiles(path), 3);
  } finally {
    store.close();
  }
  const restarted = new VersionedCompositionStore(path, clock.clock, portable);
  try {
    restarted.configure(permitted(), null);
    restarted.configure(policy(other, "PERMITTED", null), null);
    assertEquals(restarted.read(ACCOUNT, FUND).usableComposition!.source, source);
    const pending = restarted.beginRefresh(ACCOUNT, FUND);
    restarted.configure(permitted(), false);
    restarted.complete(pending, received(composition(ACCOUNT, FUND, "0.9")));
    assertEquals(countFiles(path), 2);
    assertEquals(restarted.read(other, FUND).state, "PERSISTENT");
    assert(restarted.read(other, FUND).usableComposition != null);
    assertEquals(Deno.readTextFileSync(unrelated), "Synthetic unrelated file");
  } finally {
    restarted.close();
  }
});

Deno.test("CompositionStoreTest.unsupportedAtomicMovePreservesOldRecordAndFallsBackToSession", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  let rejectMove = false;
  const operations: FileOperations = {
    ...defaultFileOperations,
    atomicReplace(staging, destination) {
      // Java: an AtomicMoveNotSupportedException, which is an IOException
      if (rejectMove) throw new IoError("Synthetic unsupported atomic move");
      defaultFileOperations.atomicReplace(staging, destination);
    },
  };
  const original = composition(ACCOUNT, FUND, "0.5");
  const store = new VersionedCompositionStore(path, clock.clock, operations);
  try {
    store.configure(permitted(), null);
    put(store, original);
    const record = onlyRecord(path);
    const old = Deno.readFileSync(record);
    rejectMove = true;
    const latest = composition(ACCOUNT, FUND, "0.8");
    const result = put(store, latest);
    assertEquals(result.state, "DISK_FAILURE");
    assertEquals(result.usableComposition!.source, latest);
    assertEquals(countFiles(path), 1);
    assertEquals(Deno.readFileSync(record), old);
  } finally {
    store.close();
  }
  const restarted = new VersionedCompositionStore(path, clock.clock);
  try {
    restarted.configure(permitted(), null);
    assertEquals(restarted.read(ACCOUNT, FUND).usableComposition!.source, original);
  } finally {
    restarted.close();
  }
});

Deno.test("CompositionStoreTest.ownedLookingDirectoryIsNeverDeletedAsACacheFile", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  let store = new VersionedCompositionStore(path, clock.clock);
  let record: string;
  try {
    store.configure(permitted(), null);
    put(store, composition(ACCOUNT, FUND, "0.8"));
    record = onlyRecord(path);
  } finally {
    store.close();
  }
  Deno.removeSync(record);
  Deno.mkdirSync(record);
  const unrelated = `${record}/unrelated.txt`;
  Deno.writeTextFileSync(unrelated, "Synthetic directory contents");
  store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(policy(ACCOUNT, "PROHIBITED", null), null);
    assertEquals(store.read(ACCOUNT, FUND).state, "DISK_FAILURE");
    assertEquals(Deno.readTextFileSync(unrelated), "Synthetic directory contents");
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.failedDiskReplacementKeepsSessionResultAndPriorFile", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    put(store, composition(ACCOUNT, FUND, "0.5"));
    const file = onlyRecord(path);
    const old = Deno.readFileSync(file);
    // An unavailable cache root must not destroy the last committed file.
    const retained = `${path}-retained`;
    Deno.renameSync(path, retained);
    const result = put(store, composition(ACCOUNT, FUND, "0.8"));
    assertEquals(result.state, "DISK_FAILURE");
    assertEquals(result.usableComposition!.source.constituents[0].weight, "0.8");
    assertEquals(countFiles(retained), 1);
    assertEquals(Deno.readFileSync(`${retained}/${file.substring(path.length + 1)}`), old);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.retentionExpiresAtOriginalRetrievalBoundaryEvenOnFailedRefresh", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    put(store, composition(ACCOUNT, FUND, "1"));
    // one millisecond short of the two days (Java: one nanosecond)
    clock.advanceSeconds(2 * DAY);
    clock.advanceMillis(-1);
    assert(store.read(ACCOUNT, FUND).usableComposition != null);
    clock.advanceMillis(1);
    const result = store.complete(store.beginRefresh(ACCOUNT, FUND), failed());
    assertEquals(result.usableComposition, null);
    assertEquals(result.cacheStatus, "EXPIRED");
    assertEquals(countFiles(path), 0);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.startupAndReducedRetentionDeleteExpiredEntriesAcrossAccount", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  let store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    put(store, composition(ACCOUNT, FUND, "1"));
    put(store, composition(ACCOUNT, instrument("second-fund"), "0.5"));
  } finally {
    store.close();
  }
  clock.advanceSeconds(12 * HOUR);
  store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(policy(ACCOUNT, "PERMITTED", 12 * HOUR), null);
    assertEquals(countFiles(path), 0);
    assertEquals(store.read(ACCOUNT, FUND).usableComposition, null);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.withdrawalAndReenableInvalidatePendingWritesButPreserveMemory", () => {
  for (const permission of ["PROHIBITED", "UNVERIFIED"] as const) {
    using temporary = new TempFolder();
    const clock = new MutableClock(START);
    const path = temporary.newFolder();
    const store = new VersionedCompositionStore(path, clock.clock);
    try {
      store.configure(permitted(), null);
      put(store, composition(ACCOUNT, FUND, "0.5"));
      const pending = store.beginRefresh(ACCOUNT, FUND);
      store.configure(policy(ACCOUNT, permission, null), null);
      assertEquals(countFiles(path), 0);
      assertEquals(store.read(ACCOUNT, FUND).state, "SESSION_ONLY");
      store.configure(permitted(), null);
      const result = store.complete(pending, received(composition(ACCOUNT, FUND, "0.8")));
      assert(result.usableComposition != null);
      assertEquals(countFiles(path), 0);
      put(store, composition(ACCOUNT, FUND, "0.9"));
      assertEquals(countFiles(path), 1);
    } finally {
      store.close();
    }
  }
});

Deno.test("CompositionStoreTest.optOutAndExplicitDeletionInvalidatePendingWrites", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    put(store, composition(ACCOUNT, FUND, "0.5"));
    let pending = store.beginRefresh(ACCOUNT, FUND);
    store.configure(permitted(), false);
    assertEquals(store.complete(pending, received(composition(ACCOUNT, FUND, "0.8"))).state, "SESSION_ONLY");
    assertEquals(countFiles(path), 0);
    store.configure(permitted(), true);
    pending = store.beginRefresh(ACCOUNT, FUND);
    store.deleteRetained(ACCOUNT);
    store.complete(pending, received(composition(ACCOUNT, FUND, "0.9")));
    assertEquals(countFiles(path), 0);
    assert(store.read(ACCOUNT, FUND).usableComposition != null);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.unknownPermissionNeverWritesEvenWithEnabledPreference", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(policy(ACCOUNT, "UNVERIFIED", null), true);
    assertEquals(put(store, composition(ACCOUNT, FUND, "0.8")).state, "SESSION_ONLY");
    assertEquals(countFiles(path), 0);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.accountProviderAndFundIsolationUseHashedPaths", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const otherAccount = providerAccount(ACCOUNT.providerId, "../../opaque/other");
  const otherProvider = providerAccount("other-provider", ACCOUNT.accountId);
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    for (const account of [ACCOUNT, otherAccount, otherProvider]) {
      store.configure(policy(account, "PERMITTED", null), null);
      put(store, composition(account, FUND, "0.8"));
    }
    const unrelated = `${path}/unrelated.txt`;
    Deno.writeTextFileSync(unrelated, "Synthetic unrelated data");
    store.configure(policy(ACCOUNT, "PROHIBITED", null), null);
    assertEquals(countFiles(path), 3);
    assertEquals(store.read(otherAccount, FUND).state, "PERSISTENT");
    assertEquals(store.read(otherProvider, FUND).state, "PERSISTENT");
    assertEquals(store.read(otherAccount, instrument("different")).usableComposition, null);
    assertEquals(Deno.readTextFileSync(unrelated), "Synthetic unrelated data");
    assert([...Deno.readDirSync(path)].every((file) => !file.name.includes("opaque")));
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.corruptChecksumSchemaAndValidationVersionsAreDiscardedOnRestart", () => {
  for (const changedByte of [0, 4, 12]) {
    using temporary = new TempFolder();
    const clock = new MutableClock(START);
    const path = temporary.newFolder();
    let store = new VersionedCompositionStore(path, clock.clock);
    try {
      store.configure(permitted(), null);
      put(store, composition(ACCOUNT, FUND, "0.8"));
    } finally {
      store.close();
    }
    const record = onlyRecord(path);
    const bytes = Deno.readFileSync(record);
    bytes[changedByte] ^= 1;
    if (changedByte < 8) bytes.set(digest(bytes.slice(0, bytes.length - 32)), bytes.length - 32);
    Deno.writeFileSync(record, bytes);
    store = new VersionedCompositionStore(path, clock.clock);
    try {
      store.configure(permitted(), null);
      const result = store.read(ACCOUNT, FUND);
      assertEquals(result.usableComposition, null);
      assertEquals(result.cacheStatus, "DISCARDED");
      assertEquals(countFiles(path), 0);
    } finally {
      store.close();
    }
  }
});

Deno.test("CompositionStoreTest.wrongIdentityAndInvalidDataInOtherwiseValidEnvelopeAreDiscarded", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  let store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    put(store, composition(ACCOUNT, FUND, "0.8"));
  } finally {
    store.close();
  }
  const record = onlyRecord(path);
  for (
    const bad of [
      composition(providerAccount("wrong", "test"), FUND, "1"),
      composition(ACCOUNT, instrument("wrong-fund"), "1"),
      composition(ACCOUNT, FUND, "1.01"),
    ]
  ) {
    Deno.writeFileSync(record, encode(bad));
    store = new VersionedCompositionStore(path, clock.clock);
    try {
      store.configure(permitted(), null);
      assertEquals(store.read(ACCOUNT, FUND).usableComposition, null);
      assertEquals(countFiles(path), 0);
    } finally {
      store.close();
    }
  }
});

Deno.test("CompositionStoreTest.futureRetrievalAndExtremeWeightsAreRejectedEqually", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  for (const store of stores(clock, temporary)) {
    try {
      store.configure(permitted(), null);
      for (const weight of ["1e-2147483647", "NaN", "2", "-1", "0." + "1".repeat(4096)]) {
        assertEquals(put(store, composition(ACCOUNT, FUND, weight)).usableComposition, null, weight.substring(0, 20));
      }
      // one millisecond before the retrieval (Java: one nanosecond)
      clock.advanceMillis(-1);
      assertEquals(put(store, composition(ACCOUNT, FUND, "1")).usableComposition, null);
      clock.set(START);
    } finally {
      store.close();
    }
  }
});

Deno.test("CompositionStoreTest.symlinkDirectoryAndRecordNeverReadOrModifyTargets", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const outside = temporary.newFolder();
  const link = `${temporary.root}/cache-link`;
  Deno.symlinkSync(outside, link);
  let store = new VersionedCompositionStore(link, clock.clock);
  try {
    store.configure(permitted(), null);
    assertEquals(put(store, composition(ACCOUNT, FUND, "1")).state, "DISK_FAILURE");
    assertEquals(countFiles(outside), 0);
  } finally {
    store.close();
  }
  const path = temporary.newFolder();
  let record: string;
  store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    put(store, composition(ACCOUNT, FUND, "1"));
    record = onlyRecord(path);
  } finally {
    store.close();
  }
  const target = `${outside}/unrelated-private-file`;
  Deno.writeTextFileSync(target, "Synthetic target must stay untouched");
  Deno.removeSync(record);
  Deno.symlinkSync(target, record);
  store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    assertEquals(store.read(ACCOUNT, FUND).usableComposition, null);
    assertEquals(Deno.readTextFileSync(target), "Synthetic target must stay untouched");
    assertFalse(exists(record));
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.normalizedTraversalIsRejectedAndConstructorDoesNotCreateDirectory", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = `${temporary.root}/missing`;
  const ignored = new VersionedCompositionStore(path, clock.clock);
  assertFalse(exists(path));
  ignored.close();
  assertThrows(() => new VersionedCompositionStore(`${path}/../other`, clock.clock), RangeError);
});

Deno.test("CompositionStoreTest.latestRefreshWinsAndClosedOrReusedTicketsCannotWrite", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const store = new VersionedCompositionStore(path, clock.clock);
  store.configure(permitted(), null);
  const earlier = store.beginRefresh(ACCOUNT, FUND);
  const later = store.beginRefresh(ACCOUNT, FUND);
  store.complete(later, received(composition(ACCOUNT, FUND, "0.8")));
  store.complete(earlier, received(composition(ACCOUNT, FUND, "0.5")));
  assertEquals(store.read(ACCOUNT, FUND).usableComposition!.source, composition(ACCOUNT, FUND, "0.8"));
  assertThrows(() => store.complete(later, failed()), RangeError);
  const pending = store.beginRefresh(ACCOUNT, FUND);
  const original = Deno.readFileSync(onlyRecord(path));
  store.close();
  assertEquals(store.complete(pending, received(composition(ACCOUNT, FUND, "1"))).state, "CLOSED");
  assertEquals(store.read(ACCOUNT, FUND).usableComposition, null);
  assertEquals(Deno.readFileSync(onlyRecord(path)), original);
});

Deno.test("CompositionStoreTest.boundedCodecRejectsOversizedCountsAndTruncation", () => {
  const source = composition(ACCOUNT, FUND, "1");
  const bytes = encode(source);
  assertEquals(decode(bytes), source);
  assertThrows(() => decode(bytes.slice(0, 20)), IoError);
  // First string's byte length follows schema and validation versions.
  new DataView(bytes.buffer).setInt32(8, 2147483647);
  bytes.set(digest(bytes.slice(0, bytes.length - 32)), bytes.length - 32);
  assertThrows(() => decode(bytes), IoError);
});

Deno.test("CompositionStoreTest.duplicateRowsDecimalTextAndAllProvenanceDatesRoundTripWithoutNormalization", () => {
  const row: Constituent = { instrument: EQUITY, weight: "0.250000000000000001" };
  const source: FundComposition = {
    provenance: {
      source: ACCOUNT,
      fund: FUND,
      retrievedAt: START,
      providerRefreshedAt: "2026-01-01T11:50:00Z",
      holdingsEffectiveDate: "2025-12-20",
    },
    denominator: "TOTAL_FUND_NAV",
    exposureBasis: "PHYSICAL_HOLDINGS",
    completeness: "UNKNOWN",
    constituents: [row, row],
  };
  const restored = decode(encode(source));
  assertEquals(restored, source);
  const validation = validate(restored)!;
  assertEquals(validation.rows.length, 2);
  assertDec(validation.shortfall, "0.499999999999999998");
});

const evidenceFiles = (directory: string) => names(directory, ".evidence").length;

Deno.test("CompositionStoreTest.classificationEvidenceSurvivesRestartIncludingEmptyAnswers", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const key = EQUITY.identifiers;
  const other = FUND.identifiers;
  const full = [evidence(EQUITY, "EQUITY", "synthetic-company")];
  const first = new VersionedCompositionStore(path, clock.clock);
  try {
    first.configure(permitted(), null);
    assertEquals(first.readEvidence(ACCOUNT, key), null);
    first.writeEvidence(ACCOUNT, key, full, first.generation(ACCOUNT));
    first.writeEvidence(ACCOUNT, other, [], first.generation(ACCOUNT));
    assertEquals(first.readEvidence(ACCOUNT, key), full);
  } finally {
    first.close();
  }
  assertEquals(evidenceFiles(path), 2);
  clock.advanceSeconds(HOUR);
  const disk = new VersionedCompositionStore(path, clock.clock);
  const session = new SessionCompositionStore(clock.clock);
  try {
    disk.configure(permitted(), null);
    session.configure(permitted(), null);
    assertEquals(disk.readEvidence(ACCOUNT, key), full);
    assertEquals(disk.readEvidence(ACCOUNT, other), []);
    assertEquals(session.readEvidence(ACCOUNT, key), null);
  } finally {
    disk.close();
    session.close();
  }
});

Deno.test("CompositionStoreTest.classificationEvidenceFollowsPolicyWithdrawalAndGeneration", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const key = EQUITY.identifiers;
  const answer = [evidence(EQUITY, "EQUITY", null)];
  const otherAccount = providerAccount("synthetic", "local-other");
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    store.configure(policy(otherAccount, "PERMITTED", null), null);
    put(store, composition(ACCOUNT, FUND, "0.5"));
    store.writeEvidence(ACCOUNT, key, answer, store.generation(ACCOUNT));
    store.writeEvidence(otherAccount, key, answer, store.generation(otherAccount));
    assertEquals(countFiles(path), 3);

    // A lookup started before withdrawal cannot store its answer afterwards.
    const stale = store.generation(ACCOUNT);
    store.configure(policy(ACCOUNT, "UNVERIFIED", null), null);
    assertEquals(countFiles(path), 1);
    assertEquals(store.readEvidence(ACCOUNT, key), null);
    store.configure(permitted(), null);
    store.writeEvidence(ACCOUNT, key, answer, stale);
    assertEquals(countFiles(path), 1);
    assertEquals(store.readEvidence(otherAccount, key), answer);

    store.writeEvidence(ACCOUNT, key, answer, store.generation(ACCOUNT));
    assertEquals(countFiles(path), 2);
    // Explicit deletion and opt-out remove only this account's evidence.
    store.deleteRetained(ACCOUNT);
    assertEquals(countFiles(path), 1);
    store.configure(permitted(), null);
    store.writeEvidence(ACCOUNT, key, answer, store.generation(ACCOUNT));
    store.configure(permitted(), false);
    assertEquals(countFiles(path), 1);
    assertEquals(store.readEvidence(ACCOUNT, key), null);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.classificationEvidenceExpiresAndCorruptRecordsAreDropped", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const key = EQUITY.identifiers;
  const answer = [evidence(EQUITY, "FUND", null)];
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    store.writeEvidence(ACCOUNT, key, answer, store.generation(ACCOUNT));
    assertEquals(store.readEvidence(ACCOUNT, key), answer);
    clock.advanceSeconds(2 * DAY);
    assertEquals(store.readEvidence(ACCOUNT, key), null);
    assertEquals(evidenceFiles(path), 0);

    clock.set(START);
    store.configure(permitted(), null);
    store.writeEvidence(ACCOUNT, key, answer, store.generation(ACCOUNT));
    const record = `${path}/${names(path, ".evidence")[0]}`;
    const bytes = Deno.readFileSync(record);
    bytes[10] ^= 1;
    Deno.writeFileSync(record, bytes);
    assertEquals(store.readEvidence(ACCOUNT, key), null);
    assertEquals(evidenceFiles(path), 0);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.unverifiedAccountNeverStoresClassificationEvidence", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const answer = [evidence(EQUITY, "EQUITY", null)];
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(policy(ACCOUNT, "UNVERIFIED", null), true);
    store.writeEvidence(ACCOUNT, EQUITY.identifiers, answer, store.generation(ACCOUNT));
    assertEquals(countFiles(path), 0);
    assertEquals(store.readEvidence(ACCOUNT, EQUITY.identifiers), null);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStoreTest.evidenceCodecRoundTripsAllAssertions", () => {
  const stored = {
    account: ACCOUNT,
    key: EQUITY.identifiers,
    storedAt: START,
    evidence: [evidence(EQUITY, "DEPOSITARY_RECEIPT", "synthetic-company"), evidence(FUND, "FUND", null)],
  };
  const bytes = encodeEvidence(stored);
  assertEquals(decodeEvidence(bytes), stored);
  assertThrows(() => decodeEvidence(bytes.slice(0, 20)), IoError);
});

Deno.test("CompositionStoreTest.answerWithoutCompositionIsStoredAndFollowsWithdrawalAndExpiry", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const key = EQUITY.identifiers;
  let store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    assertEquals(store.readNoComposition(ACCOUNT, key), null);
    const stale = store.generation(ACCOUNT);
    store.writeNoComposition(ACCOUNT, key, "UNSUPPORTED", stale);
    assertEquals(countFiles(path), 1);
  } finally {
    store.close();
  }
  clock.advanceSeconds(HOUR);
  store = new VersionedCompositionStore(path, clock.clock);
  const session = new SessionCompositionStore(clock.clock);
  try {
    store.configure(permitted(), null);
    session.configure(permitted(), null);
    assertEquals(store.readNoComposition(ACCOUNT, key), { storedAt: START, status: "UNSUPPORTED" });
    session.writeNoComposition(ACCOUNT, key, "UNAVAILABLE", session.generation(ACCOUNT));
    assertEquals(session.readNoComposition(ACCOUNT, key), null);

    // An answer started before withdrawal cannot be stored afterwards.
    const stale = store.generation(ACCOUNT);
    store.configure(policy(ACCOUNT, "UNVERIFIED", null), null);
    assertEquals(countFiles(path), 0);
    store.configure(permitted(), null);
    store.writeNoComposition(ACCOUNT, key, "UNAVAILABLE", stale);
    assertEquals(countFiles(path), 0);
    assertThrows(() => store.writeNoComposition(ACCOUNT, key, "FAILED", store.generation(ACCOUNT)), RangeError);

    // The record expires with the policy's maximum age like compositions.
    store.configure(policy(ACCOUNT, "PERMITTED", DAY), null);
    store.writeNoComposition(ACCOUNT, key, "UNAVAILABLE", store.generation(ACCOUNT));
    assertEquals(countFiles(path), 1);
    clock.advanceSeconds(2 * DAY);
    assertEquals(store.readNoComposition(ACCOUNT, key), null);
    assertEquals(countFiles(path), 0);
  } finally {
    store.close();
    session.close();
  }
});

Deno.test("CompositionStoreTest.sessionCloseDiscardsMemoryAndTicketsBelongToExactlyOneStore", () => {
  const clock = new MutableClock(START);
  const first = new SessionCompositionStore(clock.clock);
  const second = new SessionCompositionStore(clock.clock);
  try {
    first.configure(permitted(), null);
    second.configure(permitted(), null);
    put(first, composition(ACCOUNT, FUND, "0.8"));
    const ticket = first.beginRefresh(ACCOUNT, FUND);
    assertThrows(() => second.complete(ticket, failed()), RangeError);
    first.close();
    assertEquals(first.complete(ticket, failed()).usableComposition, null);
    assertEquals(first.read(ACCOUNT, FUND).usableComposition, null);
    assertEquals(second.read(ACCOUNT, FUND).usableComposition, null);
  } finally {
    first.close();
    second.close();
  }
});

Deno.test("CompositionStoreTest.withdrawalSynchronizesWithCommitAndThenDeletesItsPublishedData", () => {
  // The hooks stand in for the disk; the commit and the withdrawal run one after the other (see the header).
  class Hooked extends SessionCompositionStore {
    diskPresent = false;
    protected override supportsPersistence(): boolean {
      return true;
    }
    protected override writeDisk(): void {
      this.diskPresent = true;
    }
    protected override deleteDisk(): void {
      this.diskPresent = false;
    }
  }
  const clock = new MutableClock(START);
  const store = new Hooked(clock.clock);
  try {
    store.configure(permitted(), null);
    const ticket = store.beginRefresh(ACCOUNT, FUND);
    store.complete(ticket, received(composition(ACCOUNT, FUND, "0.8")));
    assert(store.diskPresent);
    store.configure(policy(ACCOUNT, "PROHIBITED", null), null);
    assertFalse(store.diskPresent);
    assertEquals(store.read(ACCOUNT, FUND).state, "SESSION_ONLY");
    assert(store.read(ACCOUNT, FUND).usableComposition != null);
  } finally {
    store.close();
  }
});

Deno.test("store: a closed store takes no configuration, no ticket and no unknown account", () => {
  const clock = new MutableClock(START);
  const store = new SessionCompositionStore(clock.clock);
  assertThrows(() => store.read(ACCOUNT, FUND), RangeError);
  assertThrows(() => store.deleteRetained(ACCOUNT), TypeError);
  store.configure(permitted(), null);
  assertThrows(() => store.read(ACCOUNT, { label: "", identifiers: {} }), RangeError);
  assertThrows(() => store.read(ACCOUNT, { label: "", identifiers: { a: " " } }), RangeError);
  assertEquals(store.generation(providerAccount("synthetic", "never")), -1);
  store.close();
  assertThrows(() => store.configure(permitted(), null), Error);
  assertThrows(() => store.beginRefresh(ACCOUNT, FUND), Error);
  assertEquals(store.read(ACCOUNT, FUND).state, "CLOSED");
  // a closed store neither reads nor stores evidence
  store.writeEvidence(ACCOUNT, FUND.identifiers, [], 0);
  assertEquals(store.readEvidence(ACCOUNT, FUND.identifiers), null);
  assertStrictEquals(store.readNoComposition(ACCOUNT, FUND.identifiers), null);
});

Deno.test("store: an unusable disk ends its use, and configure tries it again", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = `${temporary.root}/missing`;
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    // the directory is the application's to create: without it the disk fails, the session goes on
    store.configure(permitted(), null);
    assertEquals(put(store, composition(ACCOUNT, FUND, "0.8")).state, "DISK_FAILURE");
    store.writeEvidence(ACCOUNT, FUND.identifiers, [], store.generation(ACCOUNT));
    assertEquals(store.readEvidence(ACCOUNT, FUND.identifiers), null);
    assertEquals(store.readNoComposition(ACCOUNT, FUND.identifiers), null);
    store.writeNoComposition(ACCOUNT, FUND.identifiers, "UNAVAILABLE", store.generation(ACCOUNT));
    Deno.mkdirSync(path);
    store.configure(permitted(), null);
    assertEquals(put(store, composition(ACCOUNT, FUND, "0.9")).state, "PERSISTENT");
    assertEquals(countFiles(path), 1);
  } finally {
    store.close();
  }
});

Deno.test("store: a read beyond the retention removes the record and reports it as expired", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const writer = new VersionedCompositionStore(path, clock.clock);
  try {
    writer.configure(permitted(), null);
    put(writer, composition(ACCOUNT, FUND, "0.5"));
  } finally {
    writer.close();
  }
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    clock.advanceSeconds(DAY);
    // within retention the record stays
    assert(store.read(ACCOUNT, FUND).usableComposition != null);
    // beyond it, the read removes the record at once and says why it is gone
    clock.advanceSeconds(2 * DAY);
    const result = store.read(ACCOUNT, FUND);
    assertEquals(result.usableComposition, null);
    assertEquals(countFiles(path), 0);
    assertEquals(store.read(ACCOUNT, FUND).cacheStatus, "EXPIRED");
  } finally {
    store.close();
  }
});

/** A session store that claims a disk and takes its failures from a switch, for every kind of disk access. */
class FailingDisk extends SessionCompositionStore {
  failing = false;
  failure: Error = new IoError("Synthetic disk failure");

  protected override supportsPersistence(): boolean {
    return true;
  }
  #check() {
    if (this.failing) throw this.failure;
  }
  protected override pruneDisk(): void {
    this.#check();
  }
  protected override deleteDisk(): void {
    this.#check();
  }
  protected override readDisk(account: ProviderAccount, fund: CompositionInstrument): Snapshot {
    this.#check();
    return super.readDisk(account, fund);
  }
  protected override writeDisk(): void {
    this.#check();
  }
  protected override readEvidenceDisk(): null {
    this.#check();
    return null;
  }
  protected override writeEvidenceDisk(): void {
    this.#check();
  }
  protected override readNoCompositionDisk(): null {
    this.#check();
    return null;
  }
  protected override writeNoCompositionDisk(): void {
    this.#check();
  }
}

Deno.test("store: a failing disk ends its use for compositions, evidence and answers alike", () => {
  const operations: [string, (store: FailingDisk) => void][] = [
    ["configure", (s) => s.configure(permitted(), null)],
    ["configure without disk", (s) => s.configure(policy(ACCOUNT, "PROHIBITED", null), null)],
    ["read", (s) => s.read(ACCOUNT, instrument("unread"))],
    ["complete", (s) => s.complete(s.beginRefresh(ACCOUNT, FUND), received(composition(ACCOUNT, FUND, "0.8")))],
    ["readEvidence", (s) => s.readEvidence(ACCOUNT, FUND.identifiers)],
    ["writeEvidence", (s) => s.writeEvidence(ACCOUNT, FUND.identifiers, [], s.generation(ACCOUNT))],
    ["readNoComposition", (s) => s.readNoComposition(ACCOUNT, FUND.identifiers)],
    [
      "writeNoComposition",
      (s) => s.writeNoComposition(ACCOUNT, FUND.identifiers, "UNAVAILABLE", s.generation(ACCOUNT)),
    ],
    ["deleteRetained", (s) => s.deleteRetained(ACCOUNT)],
  ];
  for (const [name, operation] of operations) {
    const store = new FailingDisk(new MutableClock(START).clock);
    store.configure(permitted(), null);
    assertEquals(store.read(ACCOUNT, FUND).state, "PERSISTENT", name);
    store.failing = true;
    operation(store);
    assertEquals(store.read(ACCOUNT, FUND).state, "DISK_FAILURE", name);
    // configure tries the disk again
    store.failing = false;
    store.configure(permitted(), null);
    assertEquals(store.read(ACCOUNT, FUND).state, "PERSISTENT", name);
    store.close();
  }
  // a failure that is no failure of the disk is a bug and is not hidden
  const store = new FailingDisk(new MutableClock(START).clock);
  store.configure(permitted(), null);
  store.failing = true;
  store.failure = new TypeError("bug");
  assertThrows(() => store.readEvidence(ACCOUNT, FUND.identifiers), TypeError);
  assertThrows(() => store.deleteRetained(ACCOUNT), TypeError);
});

Deno.test("store: a session store that claims a disk but does not override it keeps no record", () => {
  class Claiming extends SessionCompositionStore {
    protected override supportsPersistence(): boolean {
      return true;
    }
  }
  const store = new Claiming(new MutableClock(START).clock);
  try {
    store.configure(permitted(), null);
    assertEquals(store.read(ACCOUNT, FUND).state, "PERSISTENT");
    put(store, composition(ACCOUNT, FUND, "0.8"));
    assertEquals(store.readEvidence(ACCOUNT, FUND.identifiers), null);
    store.writeEvidence(ACCOUNT, FUND.identifiers, [], store.generation(ACCOUNT));
    assertEquals(store.readNoComposition(ACCOUNT, FUND.identifiers), null);
    store.writeNoComposition(ACCOUNT, FUND.identifiers, "UNSUPPORTED", store.generation(ACCOUNT));
    store.deleteRetained(ACCOUNT);
    assertEquals(store.read(ACCOUNT, FUND).state, "PERSISTENT");
    assert(store.read(ACCOUNT, FUND).usableComposition != null);
  } finally {
    store.close();
  }
});

Deno.test("store: the sweep removes expired evidence and answers and keeps the rest", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  let store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    store.writeEvidence(ACCOUNT, EQUITY.identifiers, [evidence(EQUITY, "EQUITY", null)], store.generation(ACCOUNT));
    store.writeNoComposition(ACCOUNT, FUND.identifiers, "UNAVAILABLE", store.generation(ACCOUNT));
  } finally {
    store.close();
  }
  clock.advanceSeconds(HOUR);
  store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(policy(ACCOUNT, "PERMITTED", 2 * HOUR), null);
    assertEquals(countFiles(path), 2);
  } finally {
    store.close();
  }
  clock.advanceSeconds(HOUR);
  store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(policy(ACCOUNT, "PERMITTED", 2 * HOUR), null);
    assertEquals(countFiles(path), 0);
  } finally {
    store.close();
  }
});

Deno.test("store: a read drops a corrupt or foreign record that appeared after the sweep", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    put(store, composition(ACCOUNT, FUND, "0.8"));
    store.writeEvidence(ACCOUNT, EQUITY.identifiers, [evidence(EQUITY, "EQUITY", null)], store.generation(ACCOUNT));
    store.writeNoComposition(ACCOUNT, EQUITY.identifiers, "UNAVAILABLE", store.generation(ACCOUNT));
    const compositionFile = onlyRecord(path);
    const evidenceFile = `${path}/${names(path, ".evidence")[0]}`;
    const absence = `${path}/${names(path, ".absent")[0]}`;
    // the records are replaced after the sweep of configure, which runs again only after an hour
    const bytes = [compositionFile, evidenceFile, absence].map((file) => Deno.readFileSync(file));
    Deno.writeFileSync(compositionFile, encode(composition(ACCOUNT, instrument("elsewhere"), "0.8")));
    Deno.writeFileSync(evidenceFile, bytes[1].slice(0, 30));
    Deno.writeFileSync(absence, bytes[2].slice(0, 30));
    // the memory answers before the disk is read
    assertEquals(store.read(ACCOUNT, FUND).usableComposition!.source.provenance.fund, FUND);
    assertEquals(store.readEvidence(ACCOUNT, EQUITY.identifiers), null);
    assertEquals(store.readNoComposition(ACCOUNT, EQUITY.identifiers), null);
    assertEquals(names(path, ".evidence"), []);
    assertEquals(names(path, ".absent"), []);
    assertEquals(store.read(ACCOUNT, FUND).state, "PERSISTENT");
  } finally {
    store.close();
  }
  const restarted = new VersionedCompositionStore(path, clock.clock);
  try {
    restarted.configure(permitted(), null);
    assertEquals(restarted.read(ACCOUNT, FUND).cacheStatus, "DISCARDED");
  } finally {
    restarted.close();
  }
});

Deno.test("store: the sweep drops records that sit under the name of another key", () => {
  using temporary = new TempFolder();
  const clock = new MutableClock(START);
  const path = temporary.newFolder();
  const writer = new VersionedCompositionStore(path, clock.clock);
  try {
    writer.configure(permitted(), null);
    writer.writeEvidence(ACCOUNT, EQUITY.identifiers, [], writer.generation(ACCOUNT));
    writer.writeNoComposition(ACCOUNT, EQUITY.identifiers, "UNSUPPORTED", writer.generation(ACCOUNT));
    put(writer, composition(ACCOUNT, FUND, "0.8"));
  } finally {
    writer.close();
  }
  // each record is renamed to the name of another key, where it is found by a read and by the sweep
  const renamed = (extension: string, other: string) => {
    const old = `${path}/${names(path, extension)[0]}`;
    const prefix = old.substring(path.length + 1, path.length + 66);
    Deno.renameSync(old, `${path}/${prefix}${other}${extension}`);
  };
  const hexOf = "0".repeat(64);
  renamed(".evidence", hexOf);
  renamed(".absent", hexOf);
  renamed(".composition", hexOf);
  const store = new VersionedCompositionStore(path, clock.clock);
  try {
    store.configure(permitted(), null);
    assertEquals(countFiles(path), 0);
    assertEquals(store.read(ACCOUNT, FUND).cacheStatus, "MISS");
  } finally {
    store.close();
  }
});

Deno.test("store: file operations report a missing path and any other failure as IoError", () => {
  using temporary = new TempFolder();
  assertThrows(() => defaultFileOperations.list(`${temporary.root}/missing`), IoError);
  const file = `${temporary.root}/file`;
  Deno.writeTextFileSync(file, "x");
  assertThrows(() => defaultFileOperations.list(file), IoError);
  assertThrows(() => defaultFileOperations.atomicReplace(`${temporary.root}/missing`, file), IoError);
  assert(defaultFileOperations.supportsPosix(temporary.root) || Deno.build.os === "windows");
  // a listing that leaves the directory is a failure of the disk
  const path = temporary.newFolder();
  const store = new VersionedCompositionStore(path, new MutableClock(START).clock, {
    ...defaultFileOperations,
    list: () => [`${temporary.root}/outside`],
  });
  try {
    store.configure(permitted(), null);
    assertEquals(store.read(ACCOUNT, FUND).state, "DISK_FAILURE");
  } finally {
    store.close();
  }
  // a relative directory is taken from the working directory
  const relative = new VersionedCompositionStore("relative-cache", new MutableClock(START).clock);
  relative.close();
});
