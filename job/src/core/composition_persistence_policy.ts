// Port of io.portfoliolens.core.CompositionPersistencePolicy: policy for exactly one opaque provider/account identity.
// PERMITTED requires verified retention: the maximum age bounds retention from original retrieval (not last access);
// null means verified unlimited retention. Unknown retention must use UNVERIFIED, never PERMITTED. Non-permitted
// policies carry no retention grant. This policy grants no runtime/display/distribution rights.
import type { ProviderAccount } from "./composition.ts";

export type Permission = "PERMITTED" | "PROHIBITED" | "UNVERIFIED";
export type StorageMode = "PERSISTENT" | "SESSION_ONLY";
export type PersistenceReason = "PERMITTED" | "USER_OPT_OUT" | "POLICY_PROHIBITED" | "POLICY_UNVERIFIED";

export interface EffectiveMode {
  readonly mode: StorageMode;
  readonly reason: PersistenceReason;
}

/** `maximumAgeSeconds` is the Java `Optional<Duration>`: null for none. */
export interface CompositionPersistencePolicy {
  readonly account: ProviderAccount;
  readonly permission: Permission;
  readonly maximumAgeSeconds: number | null;
}

/** A policy; a RangeError (IllegalArgumentException) where a retention is granted without permission or is not positive. */
export function compositionPersistencePolicy(
  account: ProviderAccount,
  permission: Permission,
  maximumAgeSeconds: number | null = null,
): CompositionPersistencePolicy {
  if (permission !== "PERMITTED" && maximumAgeSeconds != null) throw new RangeError("retention without permission");
  if (maximumAgeSeconds != null && maximumAgeSeconds <= 0) throw new RangeError("retention must be positive");
  return { account, permission, maximumAgeSeconds };
}

/** Reports both the effective mode and the reason for UI/integration code. An absent preference defaults on. */
export function effectiveModeDetail(policy: CompositionPersistencePolicy, preference: boolean | null): EffectiveMode {
  if (policy.permission !== "PERMITTED") {
    return {
      mode: "SESSION_ONLY",
      reason: policy.permission === "PROHIBITED" ? "POLICY_PROHIBITED" : "POLICY_UNVERIFIED",
    };
  }
  if (!(preference ?? true)) return { mode: "SESSION_ONLY", reason: "USER_OPT_OUT" };
  return { mode: "PERSISTENT", reason: "PERMITTED" };
}

/** An absent local preference defaults on only where policy permits it. */
export const effectiveMode = (policy: CompositionPersistencePolicy, preference: boolean | null): StorageMode =>
  effectiveModeDetail(policy, preference).mode;
