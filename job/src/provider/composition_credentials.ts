// Port of io.portfoliolens.provider.CompositionCredentials: provider credentials read from the configuration. Lens never
// writes a key: the store is read-only, and a key that fails validation is treated as unavailable. No backend error
// escapes this boundary, and the key never appears in a state or message.
import type { ProviderAccount } from "../core/composition.ts";

/** Read-only source of a provider key, for example the environment or a secret file; null where there is none. */
export type KeyStore = (account: ProviderAccount) => Promise<string | null>;

export type Mode = "UNCONFIGURED" | "CONFIGURED" | "UNAVAILABLE";

/** Safe status for the job and the page; the revision is not derived from the secret. */
export interface State {
  readonly mode: Mode;
  readonly revision: bigint;
}

/**
 * A non-secret revision of the configured key, for example a salted digest. A changed revision lifts a suspension that
 * an authentication failure caused (see the budget).
 */
export type Revision = (account: ProviderAccount) => bigint;

const KEY = /^[A-Za-z0-9._~+/-]+=*$/;

/** The accepted key alphabet: printable token characters, no whitespace or line breaks. */
export function isValid(token: string | null): boolean {
  return token != null && token.length <= 8192 && KEY.test(token);
}

export class CompositionCredentials {
  readonly #store: KeyStore;
  readonly #revision: Revision;
  readonly #modes = new Map<string, Mode>();

  constructor(store: KeyStore, revision: Revision = () => 0n) {
    this.#store = store;
    this.#revision = revision;
  }

  /** The key of the account, or null where there is none or it is unusable; the state tells which. */
  async getBearerToken(account: ProviderAccount): Promise<string | null> {
    const id = `${account.providerId}\u0000${account.accountId}`;
    try {
      const token = await this.#store(account);
      if (token != null && !isValid(token)) throw new Error("invalid key");
      this.#modes.set(id, token != null ? "CONFIGURED" : "UNCONFIGURED");
      return token;
    } catch {
      this.#modes.set(id, "UNAVAILABLE");
      return null;
    }
  }

  async state(account: ProviderAccount): Promise<State> {
    await this.getBearerToken(account);
    const mode = this.#modes.get(`${account.providerId}\u0000${account.accountId}`)!;
    return { mode, revision: this.#revision(account) };
  }
}
