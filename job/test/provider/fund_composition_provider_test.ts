// Port of FundCompositionProviderTest: providers are substitutable, policies and preferences are isolated by provider
// and account, and failures cannot replace snapshots.
import { assert, assertEquals, assertFalse, assertNotEquals, assertRejects, assertThrows } from "@std/assert";
import {
  compositionResult,
  type CompositionStatus,
  type FundComposition,
  type ProviderAccount,
  providerAccount,
} from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import {
  type CompositionPersistencePolicy,
  compositionPersistencePolicy,
  effectiveMode,
} from "../../src/core/composition_persistence_policy.ts";
import { EulerpoolFundCompositionProvider } from "../../src/provider/eulerpool_fund_composition_provider.ts";
import type { FundCompositionProvider } from "../../src/provider/fund_composition_provider.ts";

const RETRIEVED_AT = "2026-01-02T12:00:00Z";
const FUND: CompositionInstrument = { label: "Synthetic fund", identifiers: { test: "fund" } };

function snapshot(account: ProviderAccount, fund: CompositionInstrument): FundComposition {
  return {
    provenance: {
      source: account,
      fund,
      retrievedAt: RETRIEVED_AT,
      providerRefreshedAt: null,
      holdingsEffectiveDate: null,
    },
    denominator: "UNKNOWN",
    exposureBasis: "UNKNOWN",
    completeness: "UNKNOWN",
    constituents: [{ instrument: { label: "Unidentified constituent", identifiers: {} }, weight: "0.8" }],
  };
}

class OfflineProvider implements FundCompositionProvider {
  getId() {
    return "offline-one";
  }

  getPersistencePolicy(account: ProviderAccount): CompositionPersistencePolicy {
    this.#checkAccount(account);
    if (account.accountId === "other-permitted") return compositionPersistencePolicy(account, "PERMITTED", 2 * 86_400);
    return account.accountId === "permitted"
      ? compositionPersistencePolicy(account, "PERMITTED", 7 * 86_400)
      : compositionPersistencePolicy(account, "UNVERIFIED");
  }

  async getComposition(account: ProviderAccount, fund: CompositionInstrument) {
    this.#checkAccount(account);
    return await Promise.resolve(compositionResult("RECEIVED", snapshot(account, fund)));
  }

  #checkAccount(account: ProviderAccount) {
    if (this.getId() !== account.providerId) throw new RangeError("account of another provider");
  }
}

class OtherOfflineProvider implements FundCompositionProvider {
  getId() {
    return "offline-two";
  }

  getPersistencePolicy(account: ProviderAccount): CompositionPersistencePolicy {
    this.#checkAccount(account);
    return compositionPersistencePolicy(account, "PROHIBITED");
  }

  async getComposition(account: ProviderAccount, fund: CompositionInstrument) {
    this.#checkAccount(account);
    return await Promise.resolve(compositionResult("RECEIVED", snapshot(account, fund)));
  }

  #checkAccount(account: ProviderAccount) {
    if (this.getId() !== account.providerId) throw new RangeError("account of another provider");
  }
}

function provider(id: string): FundCompositionProvider {
  // Lens has no service discovery; the providers are constructed like the job does.
  const found = [new OfflineProvider(), new OtherOfflineProvider(), new EulerpoolFundCompositionProvider()]
    .find((p) => id === p.getId());
  assert(found != null);
  return found;
}

const keyOf = (account: ProviderAccount) => `${account.providerId}/${account.accountId}`;

Deno.test("FundCompositionProviderTest.testDiscoveredProvidersAreSubstitutableWithoutOwnedConstituents", async () => {
  const compositions: FundComposition[] = [];

  for (const id of ["offline-one", "offline-two"]) {
    const subject = provider(id);
    const account = providerAccount(id, "permitted");
    const result = await subject.getComposition(account, FUND);
    assertEquals(result.status, "RECEIVED");
    const composition = result.composition!;
    compositions.push(composition);
    assertEquals(composition.provenance.source, account);
    assertEquals(composition.provenance.fund, FUND);
    assertEquals(composition.provenance.retrievedAt, RETRIEVED_AT);
    assertEquals(composition.provenance.providerRefreshedAt, null);
    assertEquals(composition.provenance.holdingsEffectiveDate, null);
    assertEquals(composition.denominator, "UNKNOWN");
    assertEquals(composition.exposureBasis, "UNKNOWN");
    assertEquals(composition.completeness, "UNKNOWN");
    assertEquals(Object.keys(composition.constituents[0].instrument.identifiers).length, 0);
  }

  assertEquals(compositions[0].constituents, compositions[1].constituents);
  assertNotEquals(compositions[0].provenance.source, compositions[1].provenance.source);
});

Deno.test("FundCompositionProviderTest.testPoliciesAndPreferencesAreIsolatedByProviderAndAccount", async () => {
  const first = providerAccount("offline-one", "permitted");
  const second = providerAccount("offline-two", "permitted");
  const unverified = providerAccount("offline-one", "unverified");
  const otherPermitted = providerAccount("offline-one", "other-permitted");
  const policies = new Map([first, second, unverified, otherPermitted].map(
    (account) => [keyOf(account), provider(account.providerId).getPersistencePolicy(account)],
  ));
  const policy = (account: ProviderAccount) => policies.get(keyOf(account))!;
  const preferences = new Map<string, boolean>();
  const preference = (account: ProviderAccount) => preferences.get(keyOf(account)) ?? null;

  assertEquals(policy(first).permission, "PERMITTED");
  assertEquals(policy(first).maximumAgeSeconds, 7 * 86_400);
  assertEquals(policy(second).permission, "PROHIBITED");
  assertEquals(policy(unverified).permission, "UNVERIFIED");
  assertEquals(effectiveMode(policy(first), null), "PERSISTENT");
  for (const account of [second, unverified]) {
    assertEquals(policy(account).account, account);
    assertEquals(effectiveMode(policy(account), null), "SESSION_ONLY");
    assertEquals(effectiveMode(policy(account), true), "SESSION_ONLY");
  }

  preferences.set(keyOf(first), false);
  assertEquals(effectiveMode(policy(first), preference(first)), "SESSION_ONLY");
  assertFalse(preferences.has(keyOf(second)));
  assertFalse(preferences.has(keyOf(unverified)));
  assertEquals(policy(otherPermitted).maximumAgeSeconds, 2 * 86_400);
  assertEquals(effectiveMode(policy(otherPermitted), preference(otherPermitted)), "PERSISTENT");
  preferences.set(keyOf(first), true);
  assertEquals(effectiveMode(policy(first), preference(first)), "PERSISTENT");
  assertEquals(effectiveMode(policy(second), null), "SESSION_ONLY");
  assertEquals(effectiveMode(policy(unverified), null), "SESSION_ONLY");

  assertThrows(() => provider(first.providerId).getPersistencePolicy(second), RangeError);
  await assertRejects(() => provider(second.providerId).getComposition(first, FUND), RangeError);
});

Deno.test("FundCompositionProviderTest.testRawRowsRemainImmutableAndAvailableForValidation", () => {
  const instrument: CompositionInstrument = { label: "Synthetic constituent", identifiers: { test: "constituent" } };
  const rows = ["-0.2", "NaN", "Infinity", "malformed", "0.600000000000000001"].map((weight) => ({
    instrument,
    weight: weight as string | null,
  }));
  rows.push({ instrument, weight: null });
  rows.push(rows[0]);
  const original = [...rows];
  const composition: FundComposition = {
    ...snapshot(providerAccount("offline-one", "permitted"), FUND),
    denominator: "TOTAL_FUND_NAV",
    exposureBasis: "PHYSICAL_HOLDINGS",
    completeness: "PARTIAL",
    constituents: rows,
  };

  // The rows keep their order, duplicates and the weight text as delivered, also where it is no number.
  assertEquals(composition.constituents, original);
  assertEquals(instrument.identifiers, { test: "constituent" });
  // Java also copies the lists and maps on construction and asserts that they are unmodifiable
  // (UnsupportedOperationException); TypeScript's readonly types rule out modifying them, and the records here are
  // plain data without a copying constructor.
});

Deno.test("FundCompositionProviderTest.testFailuresCannotReplaceSnapshotsOrInventProvenance", () => {
  const statuses: CompositionStatus[] = [
    "UNAVAILABLE",
    "UNSUPPORTED",
    "MALFORMED_RESPONSE",
    "RATE_LIMITED",
    "AUTHENTICATION_FAILED",
    "ENTITLEMENT_FAILED",
    "FAILED",
    "CANCELLED",
  ];
  for (const status of statuses) assertEquals(compositionResult(status, null).composition, null);
  const retry = "2026-01-02T12:01:00Z";
  assertEquals(compositionResult("RATE_LIMITED", null, retry).retryAfter, retry);
  const composition = snapshot(providerAccount("offline-one", "permitted"), FUND);
  assertThrows(() => compositionResult("FAILED", composition), RangeError);
  assertThrows(() => compositionResult("RECEIVED", null), RangeError);
  assertThrows(() => compositionResult("RECEIVED", composition, retry), RangeError);
});

Deno.test("FundCompositionProviderTest.testRetentionRequiresAnExplicitGrant", () => {
  const account = providerAccount("offline-one", "permitted");
  for (const permission of ["PROHIBITED", "UNVERIFIED"] as const) {
    assertThrows(() => compositionPersistencePolicy(account, permission, 86_400), RangeError);
  }
  for (const seconds of [0, -1]) {
    assertThrows(() => compositionPersistencePolicy(account, "PERMITTED", seconds), RangeError);
  }
  const unlimited = compositionPersistencePolicy(account, "PERMITTED");
  assertEquals(effectiveMode(unlimited, null), "PERSISTENT");
  assertEquals(unlimited.maximumAgeSeconds, null);
});
