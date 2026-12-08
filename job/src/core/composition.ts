// Ports of io.portfoliolens.core.ProviderAccount, CompositionProvenance, FundComposition and CompositionResult: a
// fund's composition as a provider delivered it. Instants are ISO text, dates ISO dates.
import type { CompositionInstrument } from "./composition_instrument.ts";

/** A provider ID and an opaque local account ID, never a credential or login. */
export interface ProviderAccount {
  readonly providerId: string;
  readonly accountId: string;
}

export function providerAccount(providerId: string, accountId: string): ProviderAccount {
  if (providerId.trim() === "" || accountId.trim() === "") throw new RangeError("blank provider or account");
  return { providerId, accountId };
}

export interface CompositionProvenance {
  readonly source: ProviderAccount;
  readonly fund: CompositionInstrument;
  readonly retrievedAt: string;
  readonly providerRefreshedAt: string | null;
  readonly holdingsEffectiveDate: string | null;
}

export type Denominator = "TOTAL_FUND_NAV" | "REPORTED_HOLDINGS" | "UNKNOWN";
export type ExposureBasis = "PHYSICAL_HOLDINGS" | "SYNTHETIC_COLLATERAL" | "DERIVATIVE_EXPOSURE" | "UNKNOWN";
export type Completeness = "COMPLETE" | "PARTIAL" | "UNKNOWN";

/**
 * A row. The weight is a decimal fraction (one represents 100%) as the original text, signed values and malformed or
 * nonfinite tokens kept for validation; null means missing.
 */
export interface Constituent {
  readonly instrument: CompositionInstrument;
  readonly weight: string | null;
}

/**
 * Immutable source snapshot, not a validated economic decomposition. Rows retain order and duplicates. Semantic
 * declarations require provider evidence; a sum of one does not establish completeness. Unknown dates remain null in
 * the provenance rather than being inferred from retrieval time.
 */
export interface FundComposition {
  readonly provenance: CompositionProvenance;
  readonly denominator: Denominator;
  readonly exposureBasis: ExposureBasis;
  readonly completeness: Completeness;
  readonly constituents: readonly Constituent[];
}

export type CompositionStatus =
  | "RECEIVED"
  | "UNAVAILABLE"
  | "UNSUPPORTED"
  | "MALFORMED_RESPONSE"
  | "RATE_LIMITED"
  | "AUTHENTICATION_FAILED"
  | "ENTITLEMENT_FAILED"
  | "FAILED"
  | "CANCELLED";

/**
 * One retrieval attempt. RECEIVED means source data is available, not that it is valid or complete. Failures never
 * contain a replacement snapshot. No raw response, exception text or credentials belong in this result.
 */
export interface CompositionResult {
  readonly status: CompositionStatus;
  readonly composition: FundComposition | null;
  readonly retryAfter: string | null;
}

export function compositionResult(
  status: CompositionStatus,
  composition: FundComposition | null,
  retryAfter: string | null = null,
): CompositionResult {
  if ((status === "RECEIVED") !== (composition != null)) throw new RangeError("a composition comes only with RECEIVED");
  if (retryAfter != null && status !== "RATE_LIMITED") throw new RangeError("retry after only when rate limited");
  return { status, composition, retryAfter };
}
