// Port of CompositionStorePreferenceToggleTest: synthetic toggling through the preference listener. The store has no
// timer and never asks the platform: only a preference change or an explicit configure call re-evaluates the effective
// persistence mode.
import { assert, assertEquals, assertFalse } from "@std/assert";
import {
  type CompositionResult,
  type FundComposition,
  type ProviderAccount,
  providerAccount,
} from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { compositionPersistencePolicy, type Permission } from "../../src/core/composition_persistence_policy.ts";
import { InMemory } from "../../src/core/composition_persistence_preferences.ts";
import type { CompositionStore } from "../../src/core/composition_store.ts";
import { VersionedCompositionStore } from "../../src/core/versioned_composition_store.ts";
import { countFiles, exists, TempFolder } from "../support/temp_folder.ts";

const START = "2026-01-01T12:00:00Z";
const CLOCK = () => new Date(START);
const A = providerAccount("provider", "account-a");
const B = providerAccount("provider", "account-b");

const policyOf = (permission: Permission) => (account: ProviderAccount) =>
  compositionPersistencePolicy(account, permission, null);
const permitted = policyOf("PERMITTED");
const unverified = policyOf("UNVERIFIED");

const instrument = (id: string): CompositionInstrument => ({
  label: `Synthetic ${id}`,
  identifiers: { "synthetic:id": id },
});

function composition(account: ProviderAccount, fund: CompositionInstrument): FundComposition {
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
    constituents: [{ instrument: instrument("equity"), weight: "1" }],
  };
}

const received = (source: FundComposition): CompositionResult => ({
  status: "RECEIVED",
  composition: source,
  retryAfter: null,
});

const put = (store: CompositionStore, account: ProviderAccount, fund: CompositionInstrument) =>
  store.complete(store.beginRefresh(account, fund), received(composition(account, fund)));

Deno.test("CompositionStorePreferenceToggleTest.toggleOffDeletesOnlyAffectedAccountAndOtherAccountSurvivesRestart", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const fundA = instrument("fund-a");
  const fundB = instrument("fund-b");
  const preferences = new InMemory();

  const store = new VersionedCompositionStore(directory, CLOCK);
  try {
    store.configure(permitted(A), true);
    store.configure(permitted(B), true);
    put(store, A, fundA);
    put(store, B, fundB);
    assertEquals(countFiles(directory), 2);

    preferences.bind(store, permitted);
    preferences.set(A, false);

    assertEquals(countFiles(directory), 1);
    assertEquals(store.read(A, fundA).state, "SESSION_ONLY");
    assert(store.read(A, fundA).usableComposition != null);
    assertEquals(store.read(B, fundB).state, "PERSISTENT");
    assert(store.read(B, fundB).usableComposition != null);
  } finally {
    store.close();
  }

  const restarted = new VersionedCompositionStore(directory, CLOCK);
  try {
    restarted.configure(permitted(A), true);
    restarted.configure(permitted(B), true);
    assertEquals(restarted.read(A, fundA).usableComposition, null);
    assert(restarted.read(B, fundB).usableComposition != null);
  } finally {
    restarted.close();
  }
});

Deno.test("CompositionStorePreferenceToggleTest.pendingTicketCannotWriteAfterToggleOff", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const fund = instrument("fund");
  const preferences = new InMemory();

  const store = new VersionedCompositionStore(directory, CLOCK);
  try {
    store.configure(permitted(A), true);
    const pending = store.beginRefresh(A, fund);

    preferences.bind(store, permitted);
    preferences.set(A, false);

    store.complete(pending, received(composition(A, fund)));
    assertEquals(countFiles(directory), 0);
    assert(store.read(A, fund).usableComposition != null);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStorePreferenceToggleTest.reEnableWritesNothingRetroactivelyButLaterRefreshPersists", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const fund = instrument("fund");
  const preferences = new InMemory();

  const store = new VersionedCompositionStore(directory, CLOCK);
  try {
    store.configure(permitted(A), true);
    put(store, A, fund);
    assertEquals(countFiles(directory), 1);

    preferences.bind(store, permitted);
    preferences.set(A, false);
    assertEquals(countFiles(directory), 0);
    assert(store.read(A, fund).usableComposition != null);

    preferences.set(A, true);
    assertEquals(countFiles(directory), 0);

    put(store, A, fund);
    assertEquals(countFiles(directory), 1);
  } finally {
    store.close();
  }
});

Deno.test("CompositionStorePreferenceToggleTest.preferenceOnWhilePolicyUnverifiedWritesNothingAndCreatesNoDirectory", () => {
  using temporary = new TempFolder();
  const directory = `${temporary.newFolder()}/cache`;
  const fund = instrument("fund");
  const preferences = new InMemory();

  const store = new VersionedCompositionStore(directory, CLOCK);
  try {
    preferences.bind(store, unverified);
    preferences.set(A, true);

    assertEquals(store.read(A, fund).state, "SESSION_ONLY");
    put(store, A, fund);
    assertFalse(exists(directory));
    assert(store.read(A, fund).usableComposition != null);
  } finally {
    store.close();
  }
});
