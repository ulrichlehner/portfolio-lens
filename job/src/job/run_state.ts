// Port of io.portfoliolens.job.RunState: what one run hands to the next (design D7): provider budget charges, backoff,
// suspension, per-fund attempt times, lookups on hold after failures and the input fingerprint. It holds instrument
// identifiers of held funds and of companies whose lookup failed, but no provider payload, no amounts and no
// credentials; the key revision is derived from the key with PBKDF2 and a random salt kept in this file, so it changes when the
// key changes.
//
// The file is the Java file, `state.json`, written like Gson's pretty printer writes it. Instants are ISO text; an
// Instant.MIN is the text "MIN" in the file. Parity: the lookups on hold are written in the order of the Java HashMap
// that holds them, keyed by their identifiers (`hashMapOrderOfHashes`); the key revision is a bigint (a Java long).
import { pbkdf2Sync } from "node:crypto";
import { join } from "node:path";
import { INSTANT_MIN, parseInstant } from "../core/dates.ts";
import type { ProviderAccount } from "../core/composition.ts";
import { type BudgetSnapshot, type Charge } from "../core/composition_request_budget.ts";
import { type Attempt } from "../core/composition_refresh_coordinator.ts";
import { type FailedLookup, failedLookup } from "../core/company_enrichment_service.ts";
import { RULES_VERSION } from "../core/composition_validator.ts";
import { IoError } from "../http/io_error.ts";
import * as AtomicFiles from "./atomic_files.ts";
import {
  asArray,
  asBoolean,
  asInt,
  asLong,
  asObject,
  asString,
  get,
  type Json,
  type Out,
  parseObject,
  prettyPrint,
} from "./gson.ts";
import type { LookupBackoff } from "./look_through_session.ts";
import { hashMapOrderOfHashes, stringHashCode } from "./java_hash_map.ts";

export const FILE = "state.json";

/** Iterations of the key derivation (OWASP's figure for PBKDF2 with HMAC-SHA-256), as in Java. */
export const KEY_ITERATIONS = 600_000;
const VERSION = 1;

/** A lookup on hold with the identifiers that it is on hold for. */
export interface BackoffEntry {
  readonly identifiers: Readonly<Record<string, string>>;
  readonly backoff: LookupBackoff;
}

/** The key of a lookup on hold in `RunState.lookupBackoff`: its identifiers, in the order of their names. */
export function backoffKey(identifiers: Readonly<Record<string, string>>): string {
  return JSON.stringify(Object.keys(identifiers).sort().map((name) => [name, identifiers[name]]));
}

const NEVER: BudgetSnapshot = { charges: [], providerRetryAt: INSTANT_MIN, accounts: [] };

/** The text of an instant in the file: "MIN" for Instant.MIN. */
const text = (instant: string) => instant === INSTANT_MIN ? "MIN" : instant;

/** The instant of a text of the file; the text "MIN" is Instant.MIN. */
function instant(value: Json | undefined): string {
  const textValue = asString(value);
  return textValue === "MIN" ? INSTANT_MIN : strictInstant(textValue);
}

/** `Instant.parse`; a TypeError where the text is no instant. */
function strictInstant(value: string): string {
  const parsed = parseInstant(value);
  if (parsed == null) throw new TypeError("not an instant");
  return parsed;
}

/** `HexFormat.parseHex`. */
function parseHex(value: string): Uint8Array {
  if (value.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(value)) throw new TypeError("not hex");
  return Uint8Array.from(value.match(/../g) ?? [], (pair) => parseInt(pair, 16));
}

const formatHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** The identifiers of an object, in the order of their names (a TreeMap). */
function identifiersOf(value: Json | undefined): Record<string, string> {
  const object = asObject(value);
  const out: Record<string, string> = {};
  for (const name of Object.keys(object).sort()) out[name] = asString(object[name]);
  return out;
}

const sorted = (identifiers: Readonly<Record<string, string>>) =>
  new Map<string, Out>(Object.keys(identifiers).sort().map((name) => [name, identifiers[name]]));

/** `Map.hashCode` of the identifiers: the sum of the hashes of the entries. */
function mapHash(identifiers: Readonly<Record<string, string>>): number {
  let hash = 0;
  for (const [name, value] of Object.entries(identifiers)) {
    hash = (hash + (stringHashCode(name) ^ stringHashCode(value))) | 0;
  }
  return hash;
}

export class RunState {
  budget: BudgetSnapshot = NEVER;
  #attempts: readonly Attempt[] = [];
  fingerprint: string | null = null;
  nextDueAt: string | null = null;
  /** Classification lookups on hold after failures, by identifiers; modifiable. */
  readonly lookupBackoff = new Map<string, BackoffEntry>();
  #failedLookups: readonly FailedLookup[] = [];
  /** Version of the composition validation rules this state was written under; 1 before it was recorded. */
  validationRules = RULES_VERSION;
  readonly #salt: Uint8Array;

  private constructor(salt: Uint8Array) {
    this.#salt = salt;
  }

  static empty(): RunState {
    return new RunState(crypto.getRandomValues(new Uint8Array(16)));
  }

  /** Reads the state; null when the file is missing. An IoError where it exists but cannot be read. */
  static read(directory: string, account: ProviderAccount): RunState | null {
    const file = join(directory, FILE);
    try {
      Deno.statSync(file);
    } catch {
      return null;
    }
    try {
      const bytes = Deno.readFileSync(file);
      const json = parseObject(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes));
      if (asInt(get(json, "version")) !== VERSION) throw new IoError("unsupported state version");
      const state = new RunState(parseHex(asString(get(json, "salt"))));
      const budget = asObject(get(json, "budget"));
      const charges: Charge[] = asArray(get(budget, "charges")).map((charge) => {
        const object = asObject(charge);
        return { at: strictInstant(asString(get(object, "at"))), units: Number(asLong(get(object, "units"))) };
      });
      const accounts = [];
      if (get(budget, "account") !== undefined) {
        const object = asObject(get(budget, "account"));
        accounts.push({
          account,
          configuration: asLong(get(object, "configuration")),
          suspended: asBoolean(get(object, "suspended")),
          retryAt: instant(get(object, "retryAt")),
        });
      }
      state.budget = { charges, providerRetryAt: instant(get(budget, "providerRetryAt")), accounts };
      state.#attempts = asArray(get(json, "attempts")).map((item): Attempt => {
        const object = asObject(item);
        return {
          identifiers: identifiersOf(get(object, "identifiers")),
          attemptedAt: strictInstant(asString(get(object, "attemptedAt"))),
          retryAt: instant(get(object, "retryAt")),
          noComposition: asBoolean(get(object, "noComposition")),
          // missing in the state of earlier releases
          composition: get(object, "composition") !== undefined && asBoolean(get(object, "composition")),
        };
      });
      state.fingerprint = get(json, "fingerprint") === undefined ? null : asString(get(json, "fingerprint"));
      if (get(json, "lookupBackoff") !== undefined) {
        for (const item of asArray(get(json, "lookupBackoff"))) {
          const object = asObject(item);
          const identifiers = identifiersOf(get(object, "identifiers"));
          state.lookupBackoff.set(backoffKey(identifiers), {
            identifiers,
            backoff: {
              failures: asInt(get(object, "failures")),
              nextAttempt: strictInstant(asString(get(object, "nextAttempt"))),
            },
          });
        }
      }
      if (get(json, "failedLookups") !== undefined) {
        state.#failedLookups = asArray(get(json, "failedLookups")).map((item) => {
          const object = asObject(item);
          return failedLookup(
            asString(get(object, "kind")),
            asString(get(object, "isin")),
            asInt(get(object, "failures")),
            strictInstant(asString(get(object, "retryAt"))),
          );
        });
      }
      state.validationRules = get(json, "validationRules") === undefined ? 1 : asInt(get(json, "validationRules"));
      state.nextDueAt = get(json, "nextDueAt") === undefined ? null : strictInstant(asString(get(json, "nextDueAt")));
      return state;
    } catch (e) {
      if (e instanceof IoError && e.message === "unsupported state version") throw e;
      throw new IoError("unreadable state file");
    }
  }

  /** An IoError where the file cannot be written. */
  write(directory: string, account: ProviderAccount): void {
    const json = new Map<string, Out>();
    json.set("version", VERSION);
    json.set("salt", formatHex(this.#salt));
    const budget = new Map<string, Out>();
    budget.set(
      "charges",
      this.budget.charges.map((charge) => new Map<string, Out>([["at", charge.at], ["units", charge.units]])),
    );
    budget.set("providerRetryAt", text(this.budget.providerRetryAt));
    const state = this.budget.accounts.find((a) =>
      a.account.providerId === account.providerId && a.account.accountId === account.accountId
    );
    if (state !== undefined) {
      budget.set(
        "account",
        new Map<string, Out>([["configuration", state.configuration], ["suspended", state.suspended], [
          "retryAt",
          text(state.retryAt),
        ]]),
      );
    }
    json.set("budget", budget);
    json.set(
      "attempts",
      this.#attempts.map((attempt) =>
        new Map<string, Out>([
          ["identifiers", sorted(attempt.identifiers)],
          ["attemptedAt", attempt.attemptedAt],
          ["retryAt", text(attempt.retryAt)],
          ["noComposition", attempt.noComposition],
          ["composition", attempt.composition],
        ])
      ),
    );
    if (this.fingerprint != null) json.set("fingerprint", this.fingerprint);
    if (this.nextDueAt != null) json.set("nextDueAt", this.nextDueAt);
    const entries = [...this.lookupBackoff.values()];
    json.set(
      "lookupBackoff",
      hashMapOrderOfHashes(entries.map((entry) => mapHash(entry.identifiers))).map((index) => {
        const { identifiers, backoff } = entries[index];
        return new Map<string, Out>([["identifiers", sorted(identifiers)], ["failures", backoff.failures], [
          "nextAttempt",
          backoff.nextAttempt,
        ]]);
      }),
    );
    json.set("validationRules", this.validationRules);
    json.set(
      "failedLookups",
      this.#failedLookups.map((lookup) =>
        new Map<string, Out>([["kind", lookup.kind], ["isin", lookup.isin], ["failures", lookup.failures], [
          "retryAt",
          lookup.retryAt,
        ]])
      ),
    );
    AtomicFiles.write(join(directory, FILE), new TextEncoder().encode(prettyPrint(json)));
  }

  get attempts(): readonly Attempt[] {
    return this.#attempts;
  }

  set attempts(attempts: readonly Attempt[]) {
    this.#attempts = [...attempts];
  }

  /** Company enrichment lookups on hold after failures. */
  get failedLookups(): readonly FailedLookup[] {
    return this.#failedLookups;
  }

  set failedLookups(lookups: readonly FailedLookup[]) {
    this.#failedLookups = [...lookups];
  }

  #revisedKey: string | null = null;
  #revision = 0n;

  /**
   * A revision of the key that changes with the key and reveals nothing about it; 0 without a key: the first 64
   * bits of a PBKDF2-HMAC-SHA-256 derivation under the salt of this file. The result for the last key is kept, as
   * the derivation is slow on purpose.
   */
  keyRevision(key: string | null): bigint {
    if (key == null) return 0n;
    if (key === this.#revisedKey) return this.#revision;
    const digest = pbkdf2Sync(key, this.#salt, KEY_ITERATIONS, 8, "sha256");
    let value = 0n;
    for (let i = 0; i < 8; i++) value = (value << 8n) | BigInt(digest[i]);
    value = BigInt.asIntN(64, value);
    this.#revisedKey = key;
    this.#revision = value === 0n ? 1n : value;
    return this.#revision;
  }
}
