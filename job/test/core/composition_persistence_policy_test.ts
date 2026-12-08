// Port of CompositionPersistencePolicyTest.
import { assertEquals, assertThrows } from "@std/assert";
import { providerAccount } from "../../src/core/composition.ts";
import {
  compositionPersistencePolicy,
  effectiveMode,
  effectiveModeDetail,
} from "../../src/core/composition_persistence_policy.ts";

const ACCOUNT = providerAccount("provider", "account");

Deno.test("CompositionPersistencePolicyTest.permittedAbsentDefaultsPersistent", () => {
  const policy = compositionPersistencePolicy(ACCOUNT, "PERMITTED");
  assertEquals(effectiveMode(policy, null), "PERSISTENT");
  assertEquals(effectiveModeDetail(policy, null).reason, "PERMITTED");
  assertEquals(effectiveMode(policy, null), effectiveModeDetail(policy, null).mode);
});

Deno.test("CompositionPersistencePolicyTest.permittedOptOutSessionOnly", () => {
  const policy = compositionPersistencePolicy(ACCOUNT, "PERMITTED");
  assertEquals(effectiveMode(policy, false), "SESSION_ONLY");
  assertEquals(effectiveModeDetail(policy, false).reason, "USER_OPT_OUT");
});

Deno.test("CompositionPersistencePolicyTest.prohibitedPreferenceOnSessionOnly", () => {
  const policy = compositionPersistencePolicy(ACCOUNT, "PROHIBITED");
  assertEquals(effectiveMode(policy, true), "SESSION_ONLY");
  assertEquals(effectiveModeDetail(policy, true).reason, "POLICY_PROHIBITED");
});

Deno.test("CompositionPersistencePolicyTest.unverifiedPreferenceOnSessionOnly", () => {
  const policy = compositionPersistencePolicy(ACCOUNT, "UNVERIFIED");
  assertEquals(effectiveMode(policy, true), "SESSION_ONLY");
  assertEquals(effectiveModeDetail(policy, true).reason, "POLICY_UNVERIFIED");
});

Deno.test("CompositionPersistencePolicyTest.unverifiedPreferenceExplicitTrueFalseSessionOnly", () => {
  const policy = compositionPersistencePolicy(ACCOUNT, "UNVERIFIED");
  assertEquals(effectiveMode(policy, true), "SESSION_ONLY");
  assertEquals(effectiveMode(policy, false), "SESSION_ONLY");
});

Deno.test("CompositionPersistencePolicyTest.effectiveModeConsistentWithDetail", () => {
  const policy = compositionPersistencePolicy(ACCOUNT, "PERMITTED", 86_400);
  for (const preference of [null, true, false]) {
    assertEquals(effectiveModeDetail(policy, preference).mode, effectiveMode(policy, preference));
  }
});

Deno.test("composition persistence policy: a retention needs permission and a positive length", () => {
  assertThrows(() => compositionPersistencePolicy(ACCOUNT, "UNVERIFIED", 60), RangeError);
  assertThrows(() => compositionPersistencePolicy(ACCOUNT, "PERMITTED", 0), RangeError);
  assertEquals(compositionPersistencePolicy(ACCOUNT, "PERMITTED", 60).maximumAgeSeconds, 60);
});
