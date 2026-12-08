// Port of io.portfoliolens.core.CompositionPersistencePreferences: application-local, non-secret persistence
// preference, keyed by provider/account. This is neither portfolio serialization nor credential storage. An absent
// value (null) means the default (on where policy permits it). Implementations must notify listeners synchronously when
// a value changes.
import type { ProviderAccount } from "./composition.ts";
import type { CompositionPersistencePolicy } from "./composition_persistence_policy.ts";
import type { CompositionStore } from "./composition_store.ts";

/** Java's AutoCloseable handle of a binding. */
export interface Closeable {
  close(): void;
}

export interface CompositionPersistencePreferences {
  get(account: ProviderAccount): boolean | null;
  set(account: ProviderAccount, enabled: boolean): void;
  /**
   * The user's explicit confirmation that the provider plan of this account allows storing its data locally. False
   * means not confirmed. This is the user's own statement, not a verified provider permission.
   */
  isLocalStorageConfirmed(account: ProviderAccount): boolean;
  setLocalStorageConfirmed(account: ProviderAccount, confirmed: boolean): void;
  /** Whether company headquarters are looked up in the public legal entity register. Not account-specific; on by default. */
  isRegisterLookupEnabled(): boolean;
  setRegisterLookupEnabled(enabled: boolean): void;
  addListener(listener: (account: ProviderAccount) => void): void;
  removeListener(listener: (account: ProviderAccount) => void): void;
}

/** Convenience binder for tests and integration code: configures the store whenever a preference changes. */
export function bind(
  preferences: CompositionPersistencePreferences,
  store: CompositionStore,
  policies: (account: ProviderAccount) => CompositionPersistencePolicy,
): Closeable {
  const listener = (account: ProviderAccount) => store.configure(policies(account), preferences.get(account));
  preferences.addListener(listener);
  return { close: () => preferences.removeListener(listener) };
}

const accountKey = (account: ProviderAccount) => JSON.stringify([account.providerId, account.accountId]);

/** In-memory implementation for tests and synthetic providers. */
export class InMemory implements CompositionPersistencePreferences {
  readonly #values = new Map<string, boolean>();
  readonly #confirmations = new Map<string, boolean>();
  #registerLookup = true;
  #listeners: ((account: ProviderAccount) => void)[] = [];

  get(account: ProviderAccount): boolean | null {
    return this.#values.get(accountKey(account)) ?? null;
  }

  set(account: ProviderAccount, enabled: boolean): void {
    this.#values.set(accountKey(account), enabled);
    this.#notify(account);
  }

  isLocalStorageConfirmed(account: ProviderAccount): boolean {
    return this.#confirmations.get(accountKey(account)) ?? false;
  }

  setLocalStorageConfirmed(account: ProviderAccount, confirmed: boolean): void {
    this.#confirmations.set(accountKey(account), confirmed);
    this.#notify(account);
  }

  isRegisterLookupEnabled(): boolean {
    return this.#registerLookup;
  }

  setRegisterLookupEnabled(enabled: boolean): void {
    this.#registerLookup = enabled;
  }

  addListener(listener: (account: ProviderAccount) => void): void {
    this.#listeners = [...this.#listeners, listener];
  }

  removeListener(listener: (account: ProviderAccount) => void): void {
    const index = this.#listeners.indexOf(listener);
    if (index >= 0) this.#listeners = this.#listeners.filter((_, i) => i !== index);
  }

  bind(store: CompositionStore, policies: (account: ProviderAccount) => CompositionPersistencePolicy): Closeable {
    return bind(this, store, policies);
  }

  /** Listeners are notified from a snapshot, like the Java copy-on-write list. */
  #notify(account: ProviderAccount) {
    for (const listener of [...this.#listeners]) listener(account);
  }
}
