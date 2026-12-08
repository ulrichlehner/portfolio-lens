// Port of io.portfoliolens.provider.FundCompositionProvider: a source of fund compositions. Lens has no service
// discovery; the job constructs its providers. Implementations must reject an account whose provider ID differs from
// getId() (a RangeError). Requests carry only fund identifiers, never owned securities, quantities or portfolio data.
// Credential configuration is local and separate from these opaque account identities.
//
// Results are unvalidated source snapshots or explicit retrieval failures (see CompositionResult). A provider must
// retain unknown provenance and allocation semantics rather than inferring them from successful retrieval.
//
// Persistence policy and local preference are independent per provider/account. Only PERMITTED plus an enabled
// preference allows disk reads/writes, within approved retention. Session-only mode uses the same validation and
// calculations, retaining data only in memory until exit. Policy withdrawal or opt-out must delete that account's
// retained compositions, mappings and derived results and invalidate pending writes. These are storage-consumer
// obligations, not provider disk I/O.
import type { CompositionResult, ProviderAccount } from "../core/composition.ts";
import type { CompositionInstrument } from "../core/composition_instrument.ts";
import type { CompositionPersistencePolicy } from "../core/composition_persistence_policy.ts";

export interface FundCompositionProvider {
  getId(): string;
  getPersistencePolicy(account: ProviderAccount): CompositionPersistencePolicy;
  getComposition(account: ProviderAccount, fund: CompositionInstrument): Promise<CompositionResult>;
}
