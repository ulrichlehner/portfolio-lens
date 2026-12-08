// Port of LookThroughSessionTest: the session on a fake provider, a queue executor and a clock that the test controls.
// Differences from the Java test, all in how threads are modelled: the executor starts a command and the test starts the
// queued commands without waiting for one before it starts the next (a retrieval waits for the coordinator's command,
// which the same queue holds); `drain` yields to the event loop until the queue stays empty, which is when every
// promise chain of the session has ended, as the session has no timer. A refresh reaches the executor one turn after
// the call, where a Java call that finds the tail completed starts at once.
import {
  assert,
  assertEquals,
  assertFalse,
  assertInstanceOf,
  assertNotEquals,
  assertRejects,
  assertStrictEquals,
} from "@std/assert";
import {
  type CompositionResult,
  type FundComposition,
  type ProviderAccount,
  providerAccount,
} from "../../src/core/composition.ts";
import { company } from "../../src/core/look_through_result.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import {
  type CompositionPersistencePolicy,
  compositionPersistencePolicy,
} from "../../src/core/composition_persistence_policy.ts";
import { inlineExecutor, type Refresh } from "../../src/core/composition_refresh_coordinator.ts";
import { Dec } from "../../src/core/decimal.ts";
import { accountKey } from "../../src/core/session_composition_store.ts";
import { VersionedCompositionStore } from "../../src/core/versioned_composition_store.ts";
import { identifier, instrumentEvidence, provenance } from "../../src/core/instrument_evidence.ts";
import type { InstrumentClassifier } from "../../src/core/instrument_classifier.ts";
import { companyProfile } from "../../src/core/company_profile.ts";
import { CompanyEnrichmentCache } from "../../src/core/company_enrichment_cache.ts";
import { IoError } from "../../src/http/io_error.ts";
import { logger } from "../../src/job/logger.ts";
import { type BackoffEntry } from "../../src/job/run_state.ts";
import { LookThroughSession, nextAttempt } from "../../src/job/look_through_session.ts";
import { SessionCompositionStore } from "../../src/core/session_composition_store.ts";
import { resolve as resolveInstrument } from "../../src/core/instrument_resolver.ts";
import { CompositionCredentials } from "../../src/provider/composition_credentials.ts";
import {
  EulerpoolFundCompositionProvider,
  eulerpoolResponse,
  ID as EULERPOOL_ID,
} from "../../src/provider/eulerpool_fund_composition_provider.ts";
import type { FundCompositionProvider } from "../../src/provider/fund_composition_provider.ts";
import { MutableClock } from "../support/mutable_clock.ts";
import { countFiles, TempFolder } from "../support/temp_folder.ts";
import { join } from "node:path";

const ACCOUNT = providerAccount("synthetic", "test");
const POLICY = compositionPersistencePolicy(ACCOUNT, "UNVERIFIED", null);
const PERMITTED = compositionPersistencePolicy(ACCOUNT, "PERMITTED", null);

const instrument = (id: string): CompositionInstrument => ({
  label: `Synthetic ${id}`,
  identifiers: { "synthetic:id": id },
});

/** The executor of the Java test: it keeps the commands until the test runs them. */
class QueueExecutor {
  readonly tasks: (() => Promise<void>)[] = [];
  readonly #started: Promise<void>[] = [];
  readonly execute = (command: () => Promise<void>) => {
    this.tasks.push(command);
  };

  /** Starts the next command, which may wait for commands that are queued after it. */
  start(): void {
    this.#started.push(this.tasks.shift()!());
  }

  /** Runs the queue until it stays empty and every started command has ended. */
  async drain(): Promise<void> {
    let remaining = 1000;
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (this.tasks.length === 0) break;
      assert(remaining-- > 0, "Queue must terminate");
      while (this.tasks.length > 0) this.start();
    }
    await Promise.all(this.#started.splice(0));
  }
}

/** Lets the promise chains that start a command run, as a Java call that starts it at once. */
const turn = () => new Promise((resolve) => setTimeout(resolve, 0));

class Fixture {
  readonly clock = new MutableClock("2026-01-01T00:00:00Z");
  readonly executor = new QueueExecutor();
  readonly keys = new Map<string, string>();
  keyRevision = 0n;
  readonly credentials = new CompositionCredentials(
    (account) => Promise.resolve(this.keys.get(accountKey(account)) ?? null),
    () => this.keyRevision,
  );
  readonly calls: CompositionInstrument[] = [];
  unknownDenominator = false;
  /** The constituent has an ISIN, like a listed share of a real response. */
  listedChild = false;
  readonly provider: FundCompositionProvider = {
    getId: () => ACCOUNT.providerId,
    getPersistencePolicy: () => POLICY,
    getComposition: async (account, fund) => {
      this.calls.push(fund);
      if (await this.credentials.getBearerToken(account) !== "synthetic-valid") {
        return { status: "AUTHENTICATION_FAILED", composition: null, retryAfter: null };
      }
      if (JSON.stringify(fund.identifiers) === JSON.stringify(instrument("missing").identifiers)) {
        return { status: "UNAVAILABLE", composition: null, retryAfter: null };
      }
      const composition: FundComposition = {
        provenance: {
          source: account,
          fund,
          retrievedAt: this.clock.instant(),
          providerRefreshedAt: null,
          holdingsEffectiveDate: null,
        },
        denominator: this.unknownDenominator ? "UNKNOWN" : "TOTAL_FUND_NAV",
        exposureBasis: "PHYSICAL_HOLDINGS",
        completeness: "PARTIAL",
        constituents: [{
          instrument: this.listedChild
            ? { label: "Synthetic Holdings", identifiers: { ISIN: "QS0000000017" } }
            : instrument("child"),
          weight: "0.8",
        }],
      };
      return { status: "RECEIVED", composition, retryAfter: null };
    },
  };
  readonly none: InstrumentClassifier = () => Promise.resolve(null);
  readonly session = this.sessionOf(this.none);

  sessionOf(classifier: InstrumentClassifier | EulerpoolFundCompositionProvider, provider = this.provider) {
    return new LookThroughSession(provider, classifier, this.credentials, this.clock.clock, this.executor.execute);
  }

  /** Configures a key; like a changed configuration, it raises the key revision. */
  key(account: ProviderAccount, key: string): void {
    this.keys.set(accountKey(account), key);
    this.keyRevision++;
  }

  configure(): void {
    this.key(ACCOUNT, "synthetic-valid");
    this.session.configure(POLICY, null);
  }

  async refresh(id: string, manual: boolean): Promise<Refresh> {
    const result = this.session.refresh(ACCOUNT, instrument(id), manual);
    await this.executor.drain();
    return await result;
  }

  persistent(directory: string, classifier: InstrumentClassifier, policy: CompositionPersistencePolicy) {
    const restarted = new LookThroughSession(
      this.provider,
      classifier,
      this.credentials,
      this.clock.clock,
      this.executor.execute,
      new VersionedCompositionStore(directory, this.clock.clock),
    );
    restarted.configure(policy, null);
    return restarted;
  }

  advanceHours(hours: number): void {
    this.clock.advanceSeconds(hours * 3600);
  }
}

const hasLatest = (refresh: Refresh) => refresh.snapshot.latestAttempt!;

Deno.test("LookThroughSessionTest.testUnavailableAndUnvalidatedRowsDoNotStallSelection", async () => {
  const f = new Fixture();
  f.configure();
  f.unknownDenominator = true;
  const first = f.session.refresh(ACCOUNT, instrument("missing"), true);
  const second = f.session.refresh(ACCOUNT, instrument("fund-two"), true);
  const third = f.session.refresh(ACCOUNT, instrument("fund-three"), true);
  await f.executor.drain();
  assertEquals(f.calls.length, 3);
  assertEquals(hasLatest(await first).status, "UNAVAILABLE");
  for (const result of [second, third]) {
    const done = await result;
    assertEquals(done.disposition, "COMPLETED");
    assertEquals(hasLatest(done).status, "RECEIVED");
    assertEquals(done.snapshot.usableComposition, null);
  }
  // Unverified but arithmetically usable rows are retained for display and do not set a failure backoff. A manual
  // refresh is therefore admitted immediately; the automatic pass still waits for the daily cadence.
  assertEquals((await f.refresh("fund-two", true)).disposition, "COMPLETED");
  assertEquals(f.calls.length, 4);

  // The provider answered definitively for "missing": no second request.
  assertEquals((await f.refresh("missing", true)).disposition, "NO_COMPOSITION");
  assertEquals(f.calls.length, 4);
});

Deno.test("LookThroughSessionTest.testWholeSelectionDrainsAndDuplicateViewsCoalesce", async () => {
  const f = new Fixture();
  f.configure();
  const futures: Promise<Refresh>[] = [];
  for (let index = 0; index < 7; index++) futures.push(f.session.refresh(ACCOUNT, instrument(String(index)), true));
  assertStrictEquals(
    futures[4],
    f.session.refresh(ACCOUNT, { label: "Renamed", identifiers: instrument("4").identifiers }, true),
  );
  assertEquals(f.calls.length, 0);
  await f.executor.drain();
  assertEquals(f.calls.length, 7);
  for (const future of futures) {
    const done = await future;
    assertEquals(done.disposition, "COMPLETED");
    assert(done.snapshot.usableComposition != null);
  }
});

Deno.test("LookThroughSessionTest.testCorrectedCredentialsResumeAutomaticRetrieval", async () => {
  const f = new Fixture();
  f.session.configure(POLICY, null);
  f.key(ACCOUNT, "synthetic-invalid");
  assertEquals(hasLatest(await f.refresh("fund", true)).status, "AUTHENTICATION_FAILED");
  assertEquals((await f.refresh("fund", true)).disposition, "SUSPENDED");
  assertEquals(f.calls.length, 1);
  f.key(ACCOUNT, "synthetic-valid");
  assertEquals((await f.refresh("fund", false)).disposition, "COMPLETED");
  assertEquals(f.calls.length, 2);
});

Deno.test("LookThroughSessionTest.testInitialRetrievalCadenceManualRefreshAndMemoryOnlyReads", async () => {
  const f = new Fixture();
  f.session.configure(POLICY, null);
  assertEquals((await f.refresh("fund", false)).disposition, "SUSPENDED");
  assertEquals(f.calls.length, 0);
  f.configure();
  assertEquals((await f.refresh("fund", false)).disposition, "COMPLETED");
  for (let index = 0; index < 10; index++) f.session.read(ACCOUNT, instrument("fund"));
  f.clock.advanceSeconds(60);
  assertEquals((await f.refresh("fund", false)).disposition, "CADENCE");
  assertEquals(f.calls.length, 1);
  f.advanceHours(24);
  assertEquals((await f.refresh("fund", false)).disposition, "COMPLETED");
  assertEquals((await f.refresh("fund", true)).disposition, "COMPLETED");
  assertEquals(f.calls.length, 3);
});

Deno.test("LookThroughSessionTest.testStatusReadsDoNotInvalidatePendingStoreWrites", async () => {
  const f = new Fixture();
  f.configure();
  const result = f.session.refresh(ACCOUNT, instrument("fund"), true);
  await turn();
  f.executor.start();
  // Status rendering re-applies an unchanged preference while fetching.
  f.session.configure(POLICY, null);
  await f.executor.drain();
  assert((await result).snapshot.usableComposition != null);
  assert(f.session.read(ACCOUNT, instrument("fund")).usableComposition != null);
});

Deno.test("LookThroughSessionTest.testUnusableSourceKeepsItsProvenanceWithoutEnteringCalculation", async () => {
  const f = new Fixture();
  f.configure();
  f.unknownDenominator = true;
  await f.refresh("fund", true);
  const read = f.session.read(ACCOUNT, instrument("fund"));
  assert(read.latestAttempt!.composition != null);
  assertEquals(read.attemptedAt, f.clock.instant());
  assertFalse(read.usableComposition != null);
});

Deno.test("LookThroughSessionTest.testClassificationCacheIsAccountLocal", async () => {
  const f = new Fixture();
  f.configure();
  const other = providerAccount(ACCOUNT.providerId, "other");
  f.key(other, "synthetic-valid");
  let classifications = 0;
  const isolated = f.sessionOf(() => {
    classifications++;
    return Promise.resolve(null);
  });
  isolated.configure(POLICY, null);
  isolated.configure(compositionPersistencePolicy(other, "UNVERIFIED", null), null);
  for (const account of [ACCOUNT, ACCOUNT, other]) {
    const result = isolated.refresh(account, instrument("missing"), true);
    await f.executor.drain();
    await result;
  }
  assertEquals(classifications, 2);
});

Deno.test("LookThroughSessionTest.testFailedHeldClassificationCanRetryWithoutRefetchingComposition", async () => {
  const f = new Fixture();
  f.configure();
  let classifications = 0;
  const retrying = f.sessionOf(() => {
    if (++classifications === 1) return Promise.reject(new IoError("failed"));
    return Promise.resolve(null);
  });
  retrying.configure(POLICY, null);
  const first = retrying.refresh(ACCOUNT, instrument("missing"), true);
  await f.executor.drain();
  assertEquals((await first).disposition, "COMPLETED");
  f.clock.advanceSeconds(16 * 60);
  const second = retrying.refresh(ACCOUNT, instrument("missing"), true);
  await f.executor.drain();
  assertEquals((await second).disposition, "NO_COMPOSITION");
  assertEquals(classifications, 2);
  assertEquals(f.calls.length, 1);
});

Deno.test("LookThroughSessionTest.testSameIsinWithDifferentTickersReusesClassification", async () => {
  const f = new Fixture();
  f.configure();
  let classifications = 0;
  const shared = f.sessionOf(() => {
    classifications++;
    return Promise.resolve(null);
  });
  shared.configure(POLICY, null);
  for (const ticker of ["FIRST", "SECOND"]) {
    const source = { label: "Synthetic listing", identifiers: { ISIN: "SYNTHETIC100", "synthetic:ticker": ticker } };
    const result = shared.refresh(ACCOUNT, source, true);
    await f.executor.drain();
    await result;
  }
  // One common constituent and one held ISIN, not one per listing label.
  assertEquals(classifications, 2);
});

const files = (directory: string) => countFiles(directory);

Deno.test("LookThroughSessionTest.testConfirmedAccountReadsStoredCompositionAfterRestartWithoutProviderCalls", async () => {
  using temp = new TempFolder();
  const f = new Fixture();
  const directory = temp.newFolder();
  f.key(ACCOUNT, "synthetic-valid");
  let classifications = 0;
  const classifier: InstrumentClassifier = (account, source) => {
    classifications++;
    const id = source.identifiers["synthetic:id"];
    const stamp = provenance(account, "synthetic", f.clock.instant());
    return Promise.resolve(instrumentEvidence(
      source.identifiers,
      { value: identifier("synthetic:id", id), provenance: stamp },
      { value: "EQUITY", provenance: stamp },
      null,
    ));
  };

  const first = f.persistent(directory, classifier, PERMITTED);
  const initial = first.refresh(ACCOUNT, instrument("fund"), true);
  await f.executor.drain();
  assertEquals((await initial).disposition, "COMPLETED");
  assertEquals(f.calls.length, 1);
  // Held fund and its constituent were classified once each.
  assertEquals(classifications, 2);

  f.advanceHours(1);
  const second = f.persistent(directory, classifier, PERMITTED);
  const read = second.read(ACCOUNT, instrument("fund"));
  assert(read.usableComposition != null);
  assertEquals(read.resolutions.length, 1);
  assertEquals(second.classifications().length, 2);

  // An automatic pass after the restart neither requests nor classifies again.
  const automatic = second.refresh(ACCOUNT, instrument("fund"), false);
  await f.executor.drain();
  const automaticDone = await automatic;
  assertEquals(automaticDone.disposition, "CADENCE");
  assert(automaticDone.snapshot.usableComposition != null);
  assertEquals(f.calls.length, 1);
  assertEquals(classifications, 2);

  // After the cadence interval the composition is requested again.
  f.advanceHours(24);
  const due = second.refresh(ACCOUNT, instrument("fund"), false);
  await f.executor.drain();
  assertEquals((await due).disposition, "COMPLETED");
  assertEquals(f.calls.length, 2);
});

/**
 * Real wiring: the provider declares neither denominator nor exposure basis, so its composition is unverified. It is
 * still stored, used after a restart without a request, and its unclassified listed constituent is assumed to be a
 * company.
 */
Deno.test("LookThroughSessionTest.testUndeclaredProviderCompositionIsStoredAndUsedAfterRestart", async () => {
  using temp = new TempFolder();
  const f = new Fixture();
  const directory = temp.newFolder();
  f.key(ACCOUNT, "synthetic-valid");
  f.unknownDenominator = true;
  f.listedChild = true;
  const classifier: InstrumentClassifier = () => Promise.resolve(null);

  const first = f.persistent(directory, classifier, PERMITTED);
  const initial = first.refresh(ACCOUNT, instrument("fund"), true);
  await f.executor.drain();
  const initialDone = await initial;
  assertEquals(initialDone.disposition, "COMPLETED");
  assert(initialDone.snapshot.unverifiedComposition != null);
  assertEquals(compositionFiles(directory), 1);
  assertEquals(f.calls.length, 1);

  f.advanceHours(1);
  const second = f.persistent(directory, classifier, PERMITTED);
  const read = second.read(ACCOUNT, instrument("fund"));
  assertEquals(read.usableComposition, null);
  assert(read.unverifiedComposition != null);
  assertEquals(read.resolutions.length, 1);
  assertEquals(read.resolutions[0].reason, "ASSUMED_COMPANY");

  const automatic = second.refresh(ACCOUNT, instrument("fund"), false);
  await f.executor.drain();
  const automaticDone = await automatic;
  assertEquals(automaticDone.disposition, "CADENCE");
  assert(automaticDone.snapshot.unverifiedComposition != null);
  assertEquals(f.calls.length, 1);
});

/** A transient failure is neither an answer nor an assumption; it is stored nowhere and asked again. */
Deno.test("LookThroughSessionTest.testTransientClassificationFailureStaysUnresolvedAndIsRetried", async () => {
  using temp = new TempFolder();
  const f = new Fixture();
  const directory = temp.newFolder();
  f.key(ACCOUNT, "synthetic-valid");
  f.unknownDenominator = true;
  f.listedChild = true;
  let attempts = 0;
  let failing = true;
  const classifier: InstrumentClassifier = () => {
    attempts++;
    if (failing) return Promise.reject(new IoError("synthetic 503"));
    return Promise.resolve(null);
  };

  const session = f.persistent(directory, classifier, PERMITTED);
  const first = session.refresh(ACCOUNT, instrument("fund"), true);
  await f.executor.drain();
  const failed = (await first).snapshot.resolutions[0];
  assertEquals(failed.state, "UNRESOLVED");
  assertEquals(failed.lookupStatus, "FAILED");

  // Once the backoff has passed, a refresh asks again and the answer is assumed.
  failing = false;
  f.advanceHours(1);
  const again = session.refresh(ACCOUNT, instrument("fund"), true);
  await f.executor.drain();
  const answered = (await again).snapshot.resolutions[0];
  assertEquals(answered.reason, "ASSUMED_COMPANY");
  assert(attempts >= 2);
});

function compositionFiles(directory: string): number {
  return [...Deno.readDirSync(directory)].filter((entry) => entry.name.endsWith(".composition")).length;
}

Deno.test("LookThroughSessionTest.testUnverifiedAccountStoresNothingAndWithdrawalRemovesCacheContents", async () => {
  using temp = new TempFolder();
  const f = new Fixture();
  const directory = temp.newFolder();
  f.key(ACCOUNT, "synthetic-valid");
  const classifier: InstrumentClassifier = () => Promise.resolve(null);

  const unverified = f.persistent(directory, classifier, POLICY);
  const result = unverified.refresh(ACCOUNT, instrument("fund"), true);
  await f.executor.drain();
  await result;
  assertEquals(files(directory), 0);

  const confirmed = f.persistent(directory, classifier, PERMITTED);
  f.clock.advanceSeconds(2 * 24 * 3600);
  const stored = confirmed.refresh(ACCOUNT, instrument("fund"), true);
  await f.executor.drain();
  await stored;
  assert(files(directory) > 0);

  confirmed.configure(POLICY, null);
  assertEquals(files(directory), 0);
  // Analysis continues from memory for this session.
  assert(confirmed.read(ACCOUNT, instrument("fund")).usableComposition != null);
  assertEquals(files(directory), 0);

  const restarted = f.persistent(directory, classifier, PERMITTED);
  assertEquals(restarted.read(ACCOUNT, instrument("fund")).usableComposition, null);
});

Deno.test("LookThroughSessionTest.testStoredAnswerWithoutCompositionNeedsNoRequestAfterRestart", async () => {
  using temp = new TempFolder();
  const f = new Fixture();
  const directory = temp.newFolder();
  f.key(ACCOUNT, "synthetic-valid");
  const classifier: InstrumentClassifier = () => Promise.resolve(null);

  const first = f.persistent(directory, classifier, PERMITTED);
  const initial = first.refresh(ACCOUNT, instrument("missing"), false);
  await f.executor.drain();
  assertEquals((await initial).disposition, "COMPLETED");
  assertEquals(f.calls.length, 1);

  f.advanceHours(1);
  const second = f.persistent(directory, classifier, PERMITTED);
  assertEquals(second.read(ACCOUNT, instrument("missing")).latestAttempt!.status, "UNAVAILABLE");
  // An automatic pass after the restart makes no provider request.
  const automatic = second.refresh(ACCOUNT, instrument("missing"), false);
  await f.executor.drain();
  const automaticDone = await automatic;
  assertEquals(automaticDone.disposition, "NO_COMPOSITION");
  assertEquals(automaticDone.snapshot.latestAttempt!.status, "UNAVAILABLE");
  assertEquals(f.calls.length, 1);

  // After the cadence interval the instrument is asked once again.
  f.advanceHours(24);
  const third = f.persistent(directory, classifier, PERMITTED);
  const due = third.refresh(ACCOUNT, instrument("missing"), false);
  await f.executor.drain();
  assertEquals((await due).disposition, "COMPLETED");
  assertEquals(f.calls.length, 2);

  // Withdrawal removes the stored answer; the next restart asks again.
  third.configure(POLICY, null);
  assertEquals(files(directory), 0);
  const fourth = f.persistent(directory, classifier, PERMITTED);
  assertEquals(fourth.read(ACCOUNT, instrument("missing")).latestAttempt, null);
  const again = fourth.refresh(ACCOUNT, instrument("missing"), false);
  await f.executor.drain();
  assertEquals((await again).disposition, "COMPLETED");
  assertEquals(f.calls.length, 3);
});

Deno.test("LookThroughSessionTest.testEnrichmentRunsAfterResultsOnlyWithKeyAndExposesAttributes", async () => {
  const f = new Fixture();
  const requested: string[] = [];
  const cache = new CompanyEnrichmentCache(null, f.clock.clock);
  cache.configure(POLICY, null);
  f.session.enableEnrichment({
    account: ACCOUNT,
    profiles: (_account, isin) => {
      requested.push(isin);
      return Promise.resolve(companyProfile(isin, "US", "USD", "Invented sector", null, null, f.clock.instant()));
    },
    register: {
      lookup: () => {
        throw new Error("register switched off");
      },
    },
    registerEnabled: () => false,
    cache,
    executor: inlineExecutor,
  });
  const identity = identifier("ISIN", "XX0000000017");
  const companies = [company(identity, new Dec(10), new Dec(0), [])];

  // Without a key nothing is requested, and the company is not left pending.
  await f.session.enrich(companies);
  assertEquals(requested.length, 0);
  assertEquals(f.session.companyAttributes().pending, 0);

  f.configure();
  await f.session.enrich(companies);
  assertEquals(requested, ["XX0000000017"]);
  const attributes = f.session.companyAttributes();
  assertEquals(attributes.pending, 0);
  assertEquals(attributes.attributes.get(JSON.stringify(["ISIN", "XX0000000017"]))!.sector!.value, "Invented sector");

  // A fresh cached profile is not requested again and no composition request was made.
  await f.session.enrich(companies);
  assertEquals(requested.length, 1);
  assertEquals(f.calls.length, 0);
});

Deno.test("LookThroughSessionTest.testConstituentProfileIsSharedWithEnrichmentAcrossOverlappingFunds", async () => {
  const f = new Fixture();
  const account = providerAccount(EULERPOOL_ID, "test");
  const policy = compositionPersistencePolicy(account, "UNVERIFIED", null);
  const constituent = { label: "Invented company", identifiers: { ISIN: "XX0000000017" } };
  const funds: FundCompositionProvider = {
    getId: () => EULERPOOL_ID,
    getPersistencePolicy: () => policy,
    getComposition: (requested, fund): Promise<CompositionResult> => {
      f.calls.push(fund);
      const composition: FundComposition = {
        provenance: {
          source: requested,
          fund,
          retrievedAt: f.clock.instant(),
          providerRefreshedAt: null,
          holdingsEffectiveDate: null,
        },
        denominator: "TOTAL_FUND_NAV",
        exposureBasis: "PHYSICAL_HOLDINGS",
        completeness: "PARTIAL",
        constituents: [{ instrument: constituent, weight: "0.8" }],
      };
      return Promise.resolve({ status: "RECEIVED", composition, retryAfter: null });
    },
  };
  const paths: string[] = [];
  const classifier = new EulerpoolFundCompositionProvider({
    credentials: () => Promise.resolve("synthetic-token"),
    transport: (url) => {
      paths.push(url.pathname);
      if (url.pathname === "/api/1/equity/profile/XX0000000017") {
        return Promise.resolve(
          eulerpoolResponse(200, '{"isin":"XX0000000017","sector":"Invented sector"}'),
        );
      }
      return Promise.resolve(eulerpoolResponse(404, ""));
    },
    clock: f.clock.clock,
  });
  const shared = f.sessionOf(classifier, funds);
  shared.configure(policy, null);
  const cache = new CompanyEnrichmentCache(null, f.clock.clock);
  cache.configure(policy, null);
  const profiles: string[] = [];
  shared.enableEnrichment({
    account,
    profiles: (_requested, isin) => {
      profiles.push(isin);
      return Promise.resolve(null);
    },
    register: { lookup: () => Promise.resolve(new Map()) },
    registerEnabled: () => false,
    cache,
    executor: inlineExecutor,
  });
  f.key(account, "synthetic-valid");

  // Two funds hold the same company; held funds without ISIN need no classification.
  for (const id of ["first", "second"]) {
    const result = shared.refresh(account, instrument(id), true);
    await f.executor.drain();
    assertEquals((await result).disposition, "COMPLETED");
  }
  assertEquals(paths, ["/api/1/equity/profile/XX0000000017"]);

  // Enrichment uses the profile that classification fetched.
  const identity = identifier("ISIN", "XX0000000017");
  await shared.enrich([company(identity, new Dec(10), new Dec(0), [])]);
  assertEquals(profiles.length, 0);
  assertEquals(
    shared.companyAttributes().attributes.get(JSON.stringify(["ISIN", "XX0000000017"]))!.sector!.value,
    "Invented sector",
  );
});

const FUTURE = "2999-01-01T00:00:00Z";

/** A session whose classifier fails until the test lets it answer. */
class Flaky {
  failing = true;
  calls = 0;
  readonly classifier: InstrumentClassifier = () => {
    this.calls++;
    return this.failing ? Promise.reject(new IoError("synthetic 503")) : Promise.resolve(null);
  };
}

Deno.test("the first retry waits an hour, each further one four times longer, at most a week", () => {
  const now = "2026-01-01T00:00:00Z";
  assertEquals(nextAttempt(now, 1), "2026-01-01T01:00:00Z");
  assertEquals(nextAttempt(now, 2), "2026-01-01T04:00:00Z");
  assertEquals(nextAttempt(now, 3), "2026-01-01T16:00:00Z");
  assertEquals(nextAttempt(now, 4), "2026-01-03T16:00:00Z");
  assertEquals(nextAttempt(now, 5), "2026-01-08T00:00:00Z");
  assertEquals(nextAttempt(now, 50), "2026-01-08T00:00:00Z");
  assertEquals(nextAttempt(now, 0), "2026-01-01T01:00:00Z");
});

Deno.test("the session keeps the cache in a private directory or, without one, in memory", () => {
  using folder = new TempFolder();
  const clock = new MutableClock().clock;
  assertInstanceOf(LookThroughSession.storeIn(null, clock), SessionCompositionStore);
  const directory = join(folder.root, "cache", "compositions");
  assertInstanceOf(LookThroughSession.storeIn(directory, clock), VersionedCompositionStore);
  assertEquals(Deno.statSync(directory).mode! & 0o777, 0o700);
  // a file where the directory belongs: the data stays in memory, and the log says so without a path
  const messages: string[] = [];
  const handler = (message: string) => messages.push(message);
  logger.addHandler(handler);
  try {
    const file = join(folder.root, "file");
    Deno.writeTextFileSync(file, "x");
    assertInstanceOf(LookThroughSession.storeIn(join(file, "below"), clock), SessionCompositionStore);
  } finally {
    logger.removeHandler(handler);
  }
  assertEquals(messages.length, 1);
  assert(messages[0].startsWith("composition cache unavailable, keeping data in memory:"), messages[0]);
  assertFalse(messages[0].includes(folder.root));
});

Deno.test("the session gives the job its budget and its coordinator", () => {
  const f = new Fixture();
  assertStrictEquals(f.session.budget(), f.session.budget());
  assertStrictEquals(f.session.coordinator(), f.session.coordinator());
  assertEquals(f.session.coordinator().read(ACCOUNT, instrument("none")).latestAttempt, null);
});

Deno.test("a fund that is not held is requested once and nothing of it is classified", async () => {
  const f = new Fixture();
  const flaky = new Flaky();
  const session = f.sessionOf(flaky.classifier);
  f.key(ACCOUNT, "synthetic-valid");
  session.configure(POLICY, null);
  const result = session.refreshCompositionOnly(ACCOUNT, instrument("comparison"));
  await f.executor.drain();
  assertEquals((await result).disposition, "COMPLETED");
  assertEquals(f.calls.length, 1);
  assertEquals(flaky.calls, 0);
});

Deno.test("a refresh whose executor refuses ends with that failure and frees the fund", async () => {
  const f = new Fixture();
  let refuse = true;
  const session = new LookThroughSession(f.provider, f.none, f.credentials, f.clock.clock, (command) => {
    if (refuse) throw new Error("synthetic executor failure");
    f.executor.execute(command);
  });
  f.key(ACCOUNT, "synthetic-valid");
  session.configure(POLICY, null);
  await assertRejects(() => session.refresh(ACCOUNT, instrument("fund"), true), Error, "synthetic executor failure");
  refuse = false;
  const again = session.refresh(ACCOUNT, instrument("fund"), true);
  await f.executor.drain();
  assertEquals((await again).disposition, "COMPLETED");
});

Deno.test("a provider that throws is a failed attempt and the next fund goes on", async () => {
  const f = new Fixture();
  const failing: FundCompositionProvider = {
    ...f.provider,
    getComposition: (account, fund) => {
      if (fund.label === "Synthetic broken") return Promise.reject(new Error("synthetic provider failure"));
      return f.provider.getComposition(account, fund);
    },
  };
  const session = f.sessionOf(f.none, failing);
  f.key(ACCOUNT, "synthetic-valid");
  session.configure(POLICY, null);
  const broken = session.refresh(ACCOUNT, { label: "Synthetic broken", identifiers: { "synthetic:id": "b" } }, true);
  const fine = session.refresh(ACCOUNT, instrument("fine"), true);
  await f.executor.drain();
  assertEquals((await broken).snapshot.usableComposition, null);
  assertEquals((await fine).disposition, "COMPLETED");
});

Deno.test("a listener hears the attributes change until it is removed, and the enrichment can be stopped", async () => {
  const f = new Fixture();
  assertEquals(f.session.companyAttributes().pending, 0);
  f.session.stopEnrichment();
  await f.session.enrich([]);
  const cache = new CompanyEnrichmentCache(null, f.clock.clock);
  cache.configure(POLICY, null);
  f.session.enableEnrichment({
    account: ACCOUNT,
    profiles: (_account, isin) =>
      Promise.resolve(companyProfile(isin, "US", "USD", "Invented sector", null, null, f.clock.instant())),
    register: { lookup: () => Promise.resolve(new Map()) },
    registerEnabled: () => false,
    cache,
    executor: inlineExecutor,
  });
  let heard = 0;
  const remove = f.session.addEnrichmentListener(() => heard++);
  f.key(ACCOUNT, "synthetic-valid");
  await f.session.enrich([company(identifier("ISIN", "XX0000000017"), new Dec(10), new Dec(0), [])]);
  assert(heard > 0);
  const before = heard;
  remove();
  remove();
  await f.session.enrich([company(identifier("ISIN", "XX0000000025"), new Dec(10), new Dec(0), [])]);
  assertEquals(heard, before);
  f.session.stopEnrichment();
});

Deno.test("an instrument is answered once its classification is known, here from persisted resolutions", async () => {
  using folder = new TempFolder();
  const f = new Fixture();
  f.key(ACCOUNT, "synthetic-valid");
  const session = f.persistent(folder.newFolder(), f.none, PERMITTED);
  const child = instrument("child");
  // (a miss is remembered until the configuration changes, so the instrument that is stored below is not asked first)
  assertFalse(session.answered(ACCOUNT, { label: "No identifiers", identifiers: {} }));
  const source = provenance(ACCOUNT, "synthetic-evidence", f.clock.instant());
  const classified = instrumentEvidence(
    child.identifiers,
    { value: identifier("synthetic:id", "child"), provenance: source },
    { value: "EQUITY", provenance: source },
    { value: identifier("synthetic:company", "company"), provenance: source },
  );
  const resolved = await resolveInstrument(child, [classified], () => Promise.resolve([]), () => false);
  assertNotEquals(resolved.state, "UNRESOLVED");
  const unresolved = await resolveInstrument(instrument("other"), [], () => Promise.resolve([]), () => false);
  const failed = await resolveInstrument(
    instrument("failed"),
    [],
    () => Promise.reject(new IoError("synthetic 503")),
    () => true,
  );
  const withoutIdentifiers = { ...resolved, source: { label: "No identifiers", identifiers: {} } };
  session.persistResolutions(ACCOUNT, [unresolved, failed, withoutIdentifiers, resolved]);
  assert(session.answered(ACCOUNT, child));
  assertFalse(session.answered(ACCOUNT, instrument("other")));
  assertFalse(session.answered(ACCOUNT, instrument("failed")));
  assertEquals(session.classifications().length, 1);
  // what the store holds is not written again
  session.persistResolutions(ACCOUNT, [resolved]);
  assertEquals(session.classifications().length, 1);
});

Deno.test("the catch-up asks again for the lookups that failed, once their backoff has passed", async () => {
  const f = new Fixture();
  f.listedChild = true;
  const flaky = new Flaky();
  const session = f.sessionOf(flaky.classifier);
  f.key(ACCOUNT, "synthetic-valid");
  session.configure(POLICY, null);
  const fund = instrument("fund");
  const refreshed = session.refresh(ACCOUNT, fund, true);
  await f.executor.drain();
  await refreshed;
  const afterRefresh = flaky.calls;
  assert(afterRefresh > 0);

  const backoff = new Map<string, BackoffEntry>();
  // the lookup fails again: its backoff starts, one hour
  const first = await session.catchUp(ACCOUNT, [fund, fund], FUTURE, backoff);
  assertEquals(first, { looked: 0, due: 0, held: 1, nextAttempt: "2026-01-01T01:00:00Z" });
  assertEquals(flaky.calls, afterRefresh + 1);
  assertEquals([...backoff.values()].map((entry) => entry.backoff.failures), [1]);

  // within the backoff nothing is asked
  const waiting = await session.catchUp(ACCOUNT, [fund], FUTURE, backoff);
  assertEquals(waiting, { looked: 0, due: 0, held: 1, nextAttempt: "2026-01-01T01:00:00Z" });
  assertEquals(flaky.calls, afterRefresh + 1);

  // after it, a failure lengthens the wait
  f.advanceHours(2);
  const second = await session.catchUp(ACCOUNT, [fund], FUTURE, backoff);
  assertEquals(second, { looked: 0, due: 0, held: 1, nextAttempt: "2026-01-01T06:00:00Z" });
  assertEquals([...backoff.values()].map((entry) => entry.backoff.failures), [2]);

  // an answer ends the backoff
  flaky.failing = false;
  f.advanceHours(4);
  const third = await session.catchUp(ACCOUNT, [fund], FUTURE, backoff);
  assertEquals(third, { looked: 1, due: 0, held: 0, nextAttempt: null });
  assertEquals(backoff.size, 0);

  // and a known answer is not asked again
  const calls = flaky.calls;
  assertEquals(await session.catchUp(ACCOUNT, [fund], FUTURE, backoff), {
    looked: 0,
    due: 0,
    held: 0,
    nextAttempt: null,
  });
  assertEquals(flaky.calls, calls);
});

Deno.test("the catch-up classifies a held share itself and leaves what the deadline or the budget stops as due", async () => {
  const f = new Fixture();
  const flaky = new Flaky();
  flaky.failing = false;
  const session = f.sessionOf(flaky.classifier);
  f.key(ACCOUNT, "synthetic-valid");
  session.configure(POLICY, null);
  const backoff = new Map<string, BackoffEntry>();
  const share = instrument("share");
  // the deadline has passed: nothing is asked, and the lookup is due
  const late = await session.catchUp(ACCOUNT, [share], "2020-01-01T00:00:00Z", backoff);
  assertEquals(late, { looked: 0, due: 1, held: 0, nextAttempt: null });
  assertEquals(flaky.calls, 0);
  const done = await session.catchUp(ACCOUNT, [share], FUTURE, backoff);
  assertEquals(done, { looked: 1, due: 0, held: 0, nextAttempt: null });
  assertEquals(flaky.calls, 1);
  assert(session.answered(ACCOUNT, share));
});
