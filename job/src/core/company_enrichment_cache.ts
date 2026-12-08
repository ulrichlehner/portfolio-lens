// Port of io.portfoliolens.core.CompanyEnrichmentCache: cache of company attributes keyed by ISIN, with one versioned
// file per source in a dedicated private directory. Register records are openly licensed and always stored. Provider
// profiles follow the account's persistence policy: they are written only while its effective mode is persistent, and
// otherwise kept in memory for the session. Revenue splits are handled like profiles, in a file of their own. Withdrawing
// persistence deletes the account's files; a lookup started under an earlier configuration generation can never be
// written afterwards. A stored answer without data ("not found") is cached like data, so it is not asked again before it
// is due.
//
// Changes are kept in memory and written by `flush`, so a long enrichment pass does not rewrite the file per company.
// Files contain only the attributes, retrieval dates, a schema version and an integrity digest. Without a directory, or
// after a disk failure, the cache is memory-only.
//
// The files are those of the Java cache, name for name and byte for byte (`java.io.DataOutputStream` records: big-endian
// integers, `writeUTF` text, a SHA-256 digest at the end), so a cache directory written by one is read by the other.
// Parity: a decimal does not remember trailing zeros. A revenue share is written with eight decimal places, as every
// share that the Java code builds has; any other decimal with the places that its value needs.
//
// Port notes. Java guards the cache with its monitor and a second lock for the disk, which keeps a flush from writing a
// file after a withdrawal deleted it. Every method here runs to its end without a pause, and the disk calls are
// synchronous, which is the same guarantee.
import { dirname, resolve } from "node:path";
import { IoError } from "../http/io_error.ts";
import { type Clock, instantMillis, instantText, parseDate, parseInstant } from "./dates.ts";
import type { CompanyProfile } from "./company_profile.ts";
import { companyProfile } from "./company_profile.ts";
import { digest } from "./composition_cache_codec.ts";
import type { ProviderAccount } from "./composition.ts";
import { type CompositionPersistencePolicy, effectiveMode } from "./composition_persistence_policy.ts";
import { DataIn, DataOut } from "./data_stream.ts";
import { type Dec, parseBigDecimal } from "./decimal.ts";
import { io, NoSuchFile } from "./file_io.ts";
import type { RegisterRecord } from "./register_record.ts";
import { registerRecord } from "./register_record.ts";
import { memberKey, parseMember, type RevenueSplit, revenueSplit, share } from "./revenue_split.ts";
import { accountKey } from "./session_composition_store.ts";

/** A cached answer; a null value is a stored "not found". `retrievedAt` is an ISO instant. */
export interface Cached<T> {
  readonly value: T | null;
  readonly retrievedAt: string;
}

/** How the entries of one kind are written to and read from their file. */
interface Codec<T> {
  readonly name: string;
  write(out: DataOut, value: T): void;
  read(input: DataIn, isin: string, retrieved: string): T;
}

const PROFILE_CODEC: Codec<CompanyProfile> = {
  name: "profiles",
  write(out, profile) {
    optional(out, profile.country);
    optional(out, profile.currency);
    optional(out, profile.sector);
    optional(out, profile.industry);
    optional(out, profile.marketCapMillions?.toFixed() ?? null);
  },
  read(input, isin, retrieved) {
    const country = optionalText(input);
    const currency = optionalText(input);
    const sector = optionalText(input);
    const industry = optionalText(input);
    const capitalization = optionalText(input);
    return companyProfile(
      isin,
      country,
      currency,
      sector,
      industry,
      capitalization == null ? null : decimal(capitalization),
      retrieved,
    );
  },
};

const REVENUE_CODEC: Codec<RevenueSplit> = {
  name: "revenue",
  write(out, split) {
    text(out, split.period);
    text(out, split.reportedSum.toFixed());
    out.int(count(split.shares.length));
    for (const item of split.shares) {
      text(out, memberKey(item.member));
      // parity: every share that the Java code builds has eight decimal places
      text(out, item.percent.toFixed(8));
    }
  },
  read(input, isin, retrieved) {
    const period = parseDate(readText(input));
    if (period == null) throw bad();
    const reported = decimal(readText(input));
    const size = count(input.int());
    const shares = [];
    for (let index = 0; index < size; index++) {
      const member = parseMember(readText(input));
      if (member == null) throw bad();
      shares.push(share(member, decimal(readText(input))));
    }
    return revenueSplit(isin, period, shares, reported, retrieved);
  },
};

/** The entries of one kind of one account. */
interface Section<T> {
  readonly codec: Codec<T>;
  loaded: boolean;
  dirty: boolean;
  readonly entries: Map<string, Cached<T>>;
  /** ISINs whose entry may be written: loaded or fetched in the current persistent generation. */
  readonly storable: Set<string>;
}

const section = <T>(codec: Codec<T>): Section<T> => ({
  codec,
  loaded: false,
  dirty: false,
  entries: new Map(),
  storable: new Set(),
});

interface Profiles {
  policy: CompositionPersistencePolicy | null;
  /** Whether `configure` was called, as `preference` may be null for "none". */
  configured: boolean;
  preference: boolean | null;
  persistent: boolean;
  generation: number;
  readonly account: ProviderAccount;
  readonly profiles: Section<CompanyProfile>;
  readonly revenue: Section<RevenueSplit>;
}

// deno-lint-ignore no-explicit-any
const sectionsOf = (profiles: Profiles): Section<any>[] => [profiles.profiles, profiles.revenue];

const SCHEMA_VERSION = 1;
const MAX_BYTES = 16 * 1024 * 1024;
const MAX_ENTRIES = 200000;
const MAX_TEXT = 1024;
const REGISTER_FILE = "register.companies";
const EXTENSION = ".companies";

const ENCODER = new TextEncoder();
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** The failure of a record: Java's bare IOException. */
const bad = () => new IoError("unusable record");

const equalBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((value, i) => value === b[i]);

export class CompanyEnrichmentCache {
  readonly #directory: string | null;
  readonly #clock: Clock;
  readonly #register = new Map<string, Cached<RegisterRecord>>();
  readonly #accounts = new Map<string, Profiles>();
  #registerLoaded = false;
  #registerDirty = false;
  #diskFailure = false;

  /** `directory` is the dedicated private cache directory, or null for memory only. */
  constructor(directory: string | null, clock: Clock) {
    this.#clock = clock;
    this.#directory = directory == null ? null : resolve(directory);
  }

  #disk(): boolean {
    return this.#directory != null && !this.#diskFailure;
  }

  /**
   * Applies the account's persistence policy and preference to its provider profiles. Each change starts a new
   * generation; repeating the current configuration changes nothing. When the effective mode is not persistent, the
   * account's profile file is deleted while the session keeps its profiles in memory.
   */
  configure(policy: CompositionPersistencePolicy, preference: boolean | null): void {
    const profiles = this.#accounts.get(accountKey(policy.account));
    // The usual case, called often from the user interface: nothing changed.
    if (profiles != null && sameConfiguration(profiles, policy, preference)) return;
    this.#reconfigure(policy, preference);
  }

  #state(account: ProviderAccount): Profiles {
    const key = accountKey(account);
    let state = this.#accounts.get(key);
    if (state == null) {
      state = {
        policy: null,
        configured: false,
        preference: null,
        persistent: false,
        generation: 0,
        account,
        profiles: section(PROFILE_CODEC),
        revenue: section(REVENUE_CODEC),
      };
      this.#accounts.set(key, state);
    }
    return state;
  }

  #reconfigure(policy: CompositionPersistencePolicy, preference: boolean | null): void {
    const profiles = this.#state(policy.account);
    const wasPersistent = profiles.persistent;
    profiles.generation++;
    profiles.policy = policy;
    profiles.configured = true;
    profiles.preference = preference;
    profiles.persistent = effectiveMode(policy, preference) === "PERSISTENT";
    if (!profiles.persistent) {
      // Entries fetched before stay in memory only, also after a later re-enable.
      for (const item of sectionsOf(profiles)) {
        item.storable.clear();
        item.loaded = false;
        item.dirty = false;
        if (this.#disk()) {
          try {
            this.#deleteFile(this.#file(policy.account, item.codec));
          } catch (e) {
            if (!(e instanceof IoError)) throw e;
            this.#diskFailure = true;
          }
        }
      }
      return;
    }
    if (!wasPersistent) { for (const item of sectionsOf(profiles)) item.storable.clear(); }
    for (const item of sectionsOf(profiles)) {
      if (!item.loaded && this.#disk()) {
        item.loaded = true;
        this.#load(policy.account, item);
      }
      this.#expire(profiles, item);
    }
  }

  /** Generation of the account's configuration; capture it before a profile request. */
  generation(account: ProviderAccount): number {
    return this.#accounts.get(accountKey(account))?.generation ?? 0;
  }

  #expired(retrieved: string, policy: CompositionPersistencePolicy | null): boolean {
    const now = this.#clock().getTime();
    const at = instantMillis(retrieved);
    return at > now ||
      (policy != null && policy.maximumAgeSeconds != null && now - at >= policy.maximumAgeSeconds * 1000);
  }

  // deno-lint-ignore no-explicit-any
  #expire(account: Profiles, item: Section<any>): void {
    let removed = false;
    for (const [isin, cached] of [...item.entries]) {
      if (this.#expired(cached.retrievedAt, account.policy)) {
        item.entries.delete(isin);
        removed = true;
      }
    }
    for (const isin of [...item.storable]) if (!item.entries.has(isin)) item.storable.delete(isin);
    if (removed && account.persistent) item.dirty = true;
  }

  #get<T>(account: ProviderAccount, kind: (state: Profiles) => Section<T>, isin: string): Cached<T> | null {
    const state = this.#state(account);
    const item = kind(state);
    const cached = item.entries.get(isin);
    if (cached != null && this.#expired(cached.retrievedAt, state.policy)) {
      item.entries.delete(isin);
      if (item.storable.delete(isin)) item.dirty = true;
      return null;
    }
    return cached ?? null;
  }

  #put<T>(
    account: ProviderAccount,
    kind: (state: Profiles) => Section<T>,
    isin: string,
    value: T | null,
    retrieved: string,
    generation: number,
  ): void {
    const state = this.#state(account);
    const item = kind(state);
    item.entries.set(isin, { value, retrievedAt: retrieved });
    if (state.persistent && state.generation === generation) {
      item.storable.add(isin);
      item.dirty = true;
    } else {
      item.storable.delete(isin);
    }
  }

  profile(account: ProviderAccount, isin: string): Cached<CompanyProfile> | null {
    return this.#get(account, (state) => state.profiles, isin);
  }

  /**
   * Keeps a provider answer in memory and marks it for storage when the account is persistent and its configuration is
   * still the generation captured before the request. A RangeError (IllegalArgumentException) where the profile is of
   * another ISIN.
   */
  putProfile(account: ProviderAccount, isin: string, profile: CompanyProfile | null, generation: number): void {
    if (profile != null && profile.isin !== isin) throw new RangeError("profile of another ISIN");
    this.#put(
      account,
      (state) => state.profiles,
      isin,
      profile,
      profile?.retrievedAt ?? instantText(this.#clock()),
      generation,
    );
  }

  /** The cached revenue split of an ISIN; a null value is a stored "no revenue data". */
  revenue(account: ProviderAccount, isin: string): Cached<RevenueSplit> | null {
    return this.#get(account, (state) => state.revenue, isin);
  }

  /** Like `putProfile`, for the revenue split. */
  putRevenue(account: ProviderAccount, isin: string, split: RevenueSplit | null, generation: number): void {
    if (split != null && split.isin !== isin) throw new RangeError("split of another ISIN");
    this.#put(
      account,
      (state) => state.revenue,
      isin,
      split,
      split?.retrievedAt ?? instantText(this.#clock()),
      generation,
    );
  }

  register(isin: string): Cached<RegisterRecord> | null {
    this.#loadRegister();
    return this.#register.get(isin) ?? null;
  }

  putRegister(isin: string, record: RegisterRecord | null): void {
    if (record != null && record.isin !== isin) throw new RangeError("record of another ISIN");
    this.#loadRegister();
    this.#register.set(isin, { value: record, retrievedAt: record?.retrievedAt ?? instantText(this.#clock()) });
    this.#registerDirty = true;
  }

  /** Reads the stored register data, so a later lookup needs no disk access. */
  preload(): void {
    this.#loadRegister();
  }

  /** Writes changed files atomically. Disk failures make the cache memory-only. */
  flush(): void {
    if (!this.#disk()) return;
    const files = new Map<string, Uint8Array>();
    try {
      if (this.#registerDirty) {
        files.set(resolve(this.#directory!, REGISTER_FILE), this.#encodeRegister());
        this.#registerDirty = false;
      }
      for (const account of this.#accounts.values()) {
        if (!account.persistent) continue;
        for (const item of sectionsOf(account)) {
          if (!item.dirty) continue;
          files.set(this.#file(account.account, item.codec), encode(account.account, item));
          item.dirty = false;
        }
      }
    } catch {
      this.#diskFailure = true;
      return;
    }
    try {
      for (const [path, bytes] of files) this.#write(path, bytes);
    } catch (e) {
      if (!(e instanceof IoError)) throw e;
      this.#diskFailure = true;
    }
  }

  // deno-lint-ignore no-explicit-any
  #file(account: ProviderAccount, codec: Codec<any>): string {
    const key = `${account.providerId.length}:${account.providerId}${account.accountId}`;
    return resolve(this.#directory!, `${codec.name}-${hex(digest(ENCODER.encode(key)))}${EXTENSION}`);
  }

  #loadRegister(): void {
    if (this.#registerLoaded) return;
    this.#registerLoaded = true;
    if (!this.#disk()) return;
    const path = resolve(this.#directory!, REGISTER_FILE);
    try {
      // Java merges the answers put before the file was read; every put reads the file first, so there are none.
      for (const [isin, cached] of decodeRegister(this.#read(path))) this.#register.set(isin, cached);
    } catch (e) {
      if (e instanceof NoSuchFile) return; // Nothing stored yet.
      // Corrupt or incompatible files are dropped and fetched again.
      this.#drop(path);
    }
  }

  #load<T>(account: ProviderAccount, item: Section<T>): void {
    const path = this.#file(account, item.codec);
    try {
      const loaded = decode(account, item.codec, this.#read(path));
      for (const [isin, cached] of loaded) {
        if (!item.entries.has(isin)) {
          item.entries.set(isin, cached);
          item.storable.add(isin);
        }
      }
    } catch (e) {
      if (e instanceof NoSuchFile) return; // Nothing stored yet.
      this.#drop(path);
    }
  }

  #drop(path: string): void {
    try {
      this.#deleteFile(path);
    } catch (e) {
      if (!(e instanceof IoError)) throw e;
      this.#diskFailure = true;
    }
  }

  /** The directory is a real directory, not a link, and no part of its path is a link. */
  #checkDirectory(): void {
    const directory = this.#directory!;
    const attributes = io(() => Deno.lstatSync(directory));
    if (!attributes.isDirectory || io(() => Deno.realPathSync(directory)) !== directory) throw bad();
  }

  #read(path: string): Uint8Array {
    this.#checkDirectory();
    const attributes = io(() => Deno.lstatSync(path));
    if (!attributes.isFile || attributes.size > MAX_BYTES) throw bad();
    const bytes = io(() => Deno.readFileSync(path));
    if (bytes.length > MAX_BYTES) throw bad();
    return bytes;
  }

  #deleteFile(path: string): void {
    try {
      this.#checkDirectory();
    } catch (e) {
      if (e instanceof NoSuchFile) return;
      throw e;
    }
    try {
      // Unlinks a link itself, never its target. Directories are refused.
      const attributes = io(() => Deno.lstatSync(path));
      if (!attributes.isFile && !attributes.isSymlink) throw bad();
      io(() => Deno.removeSync(path));
    } catch (e) {
      if (!(e instanceof NoSuchFile)) throw e; // Already absent is safe.
    }
  }

  #write(destination: string, bytes: Uint8Array): void {
    this.#checkDirectory();
    const staging = resolve(dirname(destination), `${crypto.randomUUID()}.pending`);
    const mode = Deno.build.os === "windows" ? undefined : 0o600;
    let created = false;
    try {
      const file = io(() => Deno.openSync(staging, { write: true, createNew: true, mode }));
      try {
        created = true;
        io(() => {
          let written = 0;
          while (written < bytes.length) written += file.writeSync(bytes.subarray(written));
          file.syncSync();
        });
      } finally {
        file.close();
      }
      io(() => Deno.renameSync(staging, destination));
      created = false;
    } finally {
      if (created) {
        try {
          Deno.removeSync(staging);
        } catch {
          // nothing left to remove
        }
      }
    }
  }

  #encodeRegister(): Uint8Array {
    const out = new DataOut();
    out.int(SCHEMA_VERSION);
    text(out, "register");
    out.int(count(this.#register.size));
    for (const [isin, cached] of sortedEntries(this.#register)) {
      text(out, isin);
      text(out, cached.retrievedAt);
      const value = cached.value;
      out.boolean(value != null);
      if (value != null) {
        text(out, value.lei);
        optional(out, value.headquartersCountry);
        optional(out, value.legalCountry);
      }
    }
    return seal(out);
  }
}

const sameConfiguration = (state: Profiles, policy: CompositionPersistencePolicy, preference: boolean | null) =>
  state.configured && state.policy!.account.providerId === policy.account.providerId &&
  state.policy!.account.accountId === policy.account.accountId && state.policy!.permission === policy.permission &&
  state.policy!.maximumAgeSeconds === policy.maximumAgeSeconds && state.preference === preference;

/** A TreeMap's order: by the UTF-16 code units of the key. */
function sortedEntries<T>(map: ReadonlyMap<string, T>): [string, T][] {
  return [...map].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function seal(out: DataOut): Uint8Array {
  const body = out.bytes();
  out.raw(digest(body));
  if (out.size > MAX_BYTES) throw bad();
  return out.bytes();
}

function open(bytes: Uint8Array): DataIn {
  if (bytes.length < 36 || bytes.length > MAX_BYTES) throw bad();
  const body = bytes.slice(0, bytes.length - 32);
  if (!equalBytes(digest(body), bytes.slice(body.length))) throw bad();
  const input = new DataIn(body);
  if (input.int() !== SCHEMA_VERSION) throw bad();
  return input;
}

/** A record's retrieval instant; an IoError where it is not one. */
function instant(value: string): string {
  const parsed = parseInstant(value);
  if (parsed == null) throw bad();
  return parsed;
}

function decimal(value: string): Dec {
  const parsed = parseBigDecimal(value);
  if (parsed == null) throw bad();
  return parsed;
}

function decodeRegister(bytes: Uint8Array): Map<string, Cached<RegisterRecord>> {
  const input = open(bytes);
  if (readText(input) !== "register") throw bad();
  const size = count(input.int());
  const result = new Map<string, Cached<RegisterRecord>>();
  for (let index = 0; index < size; index++) {
    const isin = readText(input);
    const retrieved = instant(readText(input));
    let value: RegisterRecord | null = null;
    if (input.boolean()) {
      value = registerRecord(isin, readText(input), optionalText(input), optionalText(input), retrieved);
    }
    if (result.has(isin)) throw bad();
    result.set(isin, { value, retrievedAt: retrieved });
  }
  if (input.available() !== 0) throw bad();
  return result;
}

function encode<T>(account: ProviderAccount, item: Section<T>): Uint8Array {
  const out = new DataOut();
  out.int(SCHEMA_VERSION);
  text(out, item.codec.name);
  text(out, account.providerId);
  text(out, account.accountId);
  const stored = new Map<string, Cached<T>>();
  for (const isin of item.storable) stored.set(isin, item.entries.get(isin)!);
  out.int(count(stored.size));
  for (const [isin, cached] of sortedEntries(stored)) {
    text(out, isin);
    text(out, cached.retrievedAt);
    out.boolean(cached.value != null);
    if (cached.value != null) item.codec.write(out, cached.value);
  }
  return seal(out);
}

function decode<T>(account: ProviderAccount, codec: Codec<T>, bytes: Uint8Array): Map<string, Cached<T>> {
  const input = open(bytes);
  if (codec.name !== readText(input)) throw bad();
  const providerId = readText(input);
  const accountId = readText(input);
  if (account.providerId !== providerId || account.accountId !== accountId) throw bad();
  const size = count(input.int());
  const result = new Map<string, Cached<T>>();
  for (let index = 0; index < size; index++) {
    const isin = readText(input);
    const retrieved = instant(readText(input));
    let value: T | null = null;
    if (input.boolean()) value = codec.read(input, isin, retrieved);
    if (result.has(isin)) throw bad();
    result.set(isin, { value, retrievedAt: retrieved });
  }
  if (input.available() !== 0) throw bad();
  return result;
}

function count(value: number): number {
  if (value < 0 || value > MAX_ENTRIES) throw bad();
  return value;
}

function text(out: DataOut, value: string): void {
  if (value.length > MAX_TEXT) throw bad();
  out.utf(value);
}

function readText(input: DataIn): string {
  const value = input.utf();
  if (value.length > MAX_TEXT) throw bad();
  return value;
}

function optional(out: DataOut, value: string | null): void {
  out.boolean(value != null);
  if (value != null) text(out, value);
}

function optionalText(input: DataIn): string | null {
  return input.boolean() ? readText(input) : null;
}
