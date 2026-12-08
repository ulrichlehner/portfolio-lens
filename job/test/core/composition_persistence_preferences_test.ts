// Port of CompositionPersistencePreferencesTest: the preference that switches the cache of an account on and off.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { type CompositionResult, type ProviderAccount, providerAccount } from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import {
  type CompositionPersistencePolicy,
  compositionPersistencePolicy,
  type Permission,
} from "../../src/core/composition_persistence_policy.ts";
import { InMemory } from "../../src/core/composition_persistence_preferences.ts";
import type { CompositionStore } from "../../src/core/composition_store.ts";
import { VersionedCompositionStore } from "../../src/core/versioned_composition_store.ts";
import { countFiles, exists, TempFolder } from "../support/temp_folder.ts";

const A = providerAccount("provider", "account-a");
const B = providerAccount("provider", "account-b");
const CLOCK = () => new Date("2026-01-01T00:00:00Z");

const policy = (account: ProviderAccount, permission: Permission): CompositionPersistencePolicy =>
  compositionPersistencePolicy(account, permission, null);

const fund = (id: string): CompositionInstrument => ({ label: "", identifiers: { isin: id } });

function composition(account: ProviderAccount, instrument: CompositionInstrument): CompositionResult {
  const body = {
    provenance: {
      source: account,
      fund: instrument,
      retrievedAt: "2026-01-01T00:00:00Z",
      providerRefreshedAt: "2025-12-31T23:50:00Z",
      holdingsEffectiveDate: null,
    },
    denominator: "TOTAL_FUND_NAV" as const,
    exposureBasis: "PHYSICAL_HOLDINGS" as const,
    completeness: "PARTIAL" as const,
    constituents: [{ instrument, weight: "1" }],
  };
  return { status: "RECEIVED", composition: body, retryAfter: null };
}

function put(store: CompositionStore, account: ProviderAccount, instrument: CompositionInstrument) {
  store.complete(store.beginRefresh(account, instrument), composition(account, instrument));
}

Deno.test("CompositionPersistencePreferencesTest.absentReturnsEmpty", () => {
  assertEquals(new InMemory().get(A), null);
});

Deno.test("CompositionPersistencePreferencesTest.setGetRoundTrip", () => {
  const preferences = new InMemory();
  preferences.set(A, false);
  assertEquals(preferences.get(A), false);
  preferences.set(A, true);
  assertEquals(preferences.get(A), true);
});

Deno.test("CompositionPersistencePreferencesTest.localStorageConfirmationDefaultsOffAndIsPerAccount", () => {
  const preferences = new InMemory();
  let count = 0;
  preferences.addListener(() => count++);
  assertFalse(preferences.isLocalStorageConfirmed(A));
  preferences.setLocalStorageConfirmed(A, true);
  assert(preferences.isLocalStorageConfirmed(A));
  assertFalse(preferences.isLocalStorageConfirmed(B));
  preferences.setLocalStorageConfirmed(A, false);
  assertFalse(preferences.isLocalStorageConfirmed(A));
  assertEquals(count, 2);
});

Deno.test("CompositionPersistencePreferencesTest.oneListenerNotificationPerChange", () => {
  const preferences = new InMemory();
  let count = 0;
  preferences.addListener(() => count++);
  preferences.set(A, false);
  preferences.set(A, true);
  assertEquals(count, 2);
});

Deno.test("CompositionPersistencePreferencesTest.perAccountIsolation", () => {
  const preferences = new InMemory();
  preferences.set(A, false);
  assertEquals(preferences.get(A), false);
  assertEquals(preferences.get(B), null);
});

Deno.test("CompositionPersistencePreferencesTest.bindAppliesConfigureAndClosedHandleStopsNotifications", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const preferences = new InMemory();
  const store = new VersionedCompositionStore(directory, CLOCK);
  try {
    const handle = preferences.bind(store, (account) => policy(account, "PERMITTED"));
    const instrument = fund("id");

    store.configure(policy(A, "PERMITTED"), true);
    put(store, A, instrument);
    assertEquals(countFiles(directory), 1);

    preferences.set(A, false);
    assertEquals(countFiles(directory), 0);
    assertEquals(store.read(A, instrument).state, "SESSION_ONLY");
    assert(store.read(A, instrument).usableComposition != null);

    handle.close();
    preferences.set(A, true);
    assertEquals(countFiles(directory), 0);
    assert(store.read(A, instrument).usableComposition != null);
  } finally {
    store.close();
  }
});

Deno.test("CompositionPersistencePreferencesTest.bindingWhileDisabledCreatesNoDirectory", () => {
  using temporary = new TempFolder();
  const directory = `${temporary.newFolder()}/cache`;
  const preferences = new InMemory();
  const store = new VersionedCompositionStore(directory, CLOCK);
  try {
    preferences.bind(store, (account) => policy(account, "UNVERIFIED"));
    preferences.set(A, true);
    assertFalse(exists(directory));
    assertEquals(store.read(A, fund("id")).usableComposition, null);
  } finally {
    store.close();
  }
});

Deno.test("preferences: the register lookup is on by default, a removed listener is not told", () => {
  const preferences = new InMemory();
  assert(preferences.isRegisterLookupEnabled());
  preferences.setRegisterLookupEnabled(false);
  assertFalse(preferences.isRegisterLookupEnabled());
  let told = 0;
  const listener = () => told++;
  preferences.addListener(listener);
  preferences.removeListener(listener);
  preferences.removeListener(listener);
  preferences.set(A, true);
  assertEquals(told, 0);
});
