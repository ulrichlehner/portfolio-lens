// Port of io.portfoliolens.core.VersionedCompositionStore: explicitly injected, dedicated local cache directory, never
// a portfolio path. The application creates that directory with private permissions in plugin state and owns exactly
// one store for it. Construction does not access disk. Explicit component/link checks reject traversal and observed
// directory aliases; record opens do not follow links. These path-based checks are NOT race-proof against a hostile
// local process replacing directories between checks and use. The application must control the directory and its
// ancestors throughout use. POSIX file permissions are applied where supported; other systems inherit the private
// application's directory permissions/ACLs. Atomic publication is required: a failing atomic move selects DISK_FAILURE
// without a non-atomic fallback.
//
// Records contain only composition models, instrument classification evidence or answers without composition,
// schema/validation versions and an integrity digest (not authentication against a malicious local user). Account and
// fund filenames are length-delimited hashes, not identifiers as paths. Atomic rename publishes complete records. No
// raw payloads, credentials, portfolio objects or derived exposure results are serialized. Policy changes/deletion and
// commit cannot interleave; tickets from an earlier policy generation cannot repopulate disk even after re-enabling.
//
// The files are those of the Java store, name for name and byte for byte: a cache directory written by one is read by
// the other. The store is synchronous like the Java one; the Deno file calls are its synchronous variants.
import { basename, dirname, isAbsolute, join, normalize, parse, resolve } from "node:path";
import { IoError } from "../http/io_error.ts";
import type { FundComposition, ProviderAccount } from "./composition.ts";
import type { CompositionInstrument } from "./composition_instrument.ts";
import type { CompositionPersistencePolicy } from "./composition_persistence_policy.ts";
import {
  decode,
  decodeAbsence,
  decodeEvidence,
  digest,
  encode,
  encodeAbsence,
  encodeEvidence,
  MAX_BYTES,
  validate,
} from "./composition_cache_codec.ts";
import type { CacheStatus, Snapshot } from "./composition_store.ts";
import type { Clock } from "./dates.ts";
import { instantOfMillis } from "./dates.ts";
import type { InstrumentEvidence } from "./instrument_evidence.ts";
import {
  type NoComposition,
  sameAccount,
  sameIdentifiers,
  SessionCompositionStore,
} from "./session_composition_store.ts";

const EXTENSION = ".composition";
const EVIDENCE_EXTENSION = ".evidence";
const ABSENCE_EXTENSION = ".absent";

/** java.nio.file.NoSuchFileException: the file or a part of its path is not there. */
export class NoSuchFile extends IoError {
  constructor() {
    super("no such file");
    this.name = "NoSuchFile";
  }
}

/** Small seam for filesystem capability/failure tests; the defaults are the real operations. */
export interface FileOperations {
  /** The paths of the entries of the directory. */
  list(directory: string): string[];
  supportsPosix(directory: string): boolean;
  atomicReplace(staging: string, destination: string): void;
}

/** Runs a file call; every failure is an IoError, a missing file a NoSuchFile (Java's checked and security exceptions). */
function io<T>(call: () => T): T {
  try {
    return call();
  } catch (e) {
    if (e instanceof IoError) throw e;
    if (e instanceof Deno.errors.NotFound) throw new NoSuchFile();
    throw new IoError("file operation failed");
  }
}

export const defaultFileOperations: FileOperations = {
  list: (directory) => io(() => [...Deno.readDirSync(directory)].map((entry) => join(directory, entry.name))),
  supportsPosix: () => Deno.build.os !== "windows",
  atomicReplace: (staging, destination) => io(() => Deno.renameSync(staging, destination)),
};

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** Length-delimited text of the values by key, hashed. */
function hash(values: Readonly<Record<string, string>>): string {
  let text = "";
  for (const [key, value] of Object.entries(values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    text += `${key.length}:${key}${value.length}:${value}`;
  }
  return hex(digest(new TextEncoder().encode(text)));
}

function prefix(account: ProviderAccount): string {
  return hash({ provider: account.providerId, account: account.accountId }) + "-";
}

const filename = (account: ProviderAccount, fund: CompositionInstrument) =>
  prefix(account) + hash(fund.identifiers) + EXTENSION;
const evidenceFilename = (account: ProviderAccount, identifiers: Readonly<Record<string, string>>) =>
  prefix(account) + hash(identifiers) + EVIDENCE_EXTENSION;
const absenceFilename = (account: ProviderAccount, identifiers: Readonly<Record<string, string>>) =>
  prefix(account) + hash(identifiers) + ABSENCE_EXTENSION;

function owned(name: string, account: ProviderAccount): boolean {
  if (!name.startsWith(prefix(account))) return false;
  const suffix = name.substring(65);
  return /^[a-f0-9]{64}\.composition$/.test(suffix) || /^[a-f0-9]{64}\.evidence$/.test(suffix) ||
    /^[a-f0-9]{64}\.absent$/.test(suffix) || /^[a-f0-9-]{36}\.pending$/.test(suffix);
}

export class VersionedCompositionStore extends SessionCompositionStore {
  readonly #directory: string;
  readonly #files: FileOperations;
  readonly #discarded = new Map<string, CacheStatus>();

  /** A RangeError (IllegalArgumentException) where the directory is not given in normalized form. */
  constructor(dedicatedCacheDirectory: string, clock: Clock, files: FileOperations = defaultFileOperations) {
    super(clock);
    this.#files = files;
    const absolute = resolveAbsolute(dedicatedCacheDirectory);
    if (absolute !== normalizeDirectory(absolute) || absolute === parse(absolute).root) {
      throw new RangeError("the directory must be normalized");
    }
    this.#directory = absolute;
  }

  protected override supportsPersistence(): boolean {
    return true;
  }

  #checkDirectory(): void {
    const root = parse(this.#directory).root;
    let component = root;
    for (const name of this.#directory.substring(root.length).split("/").filter((n) => n !== "")) {
      component = join(component, name);
      const path = component;
      const attributes = io(() => Deno.lstatSync(path));
      if (!attributes.isDirectory || attributes.isSymlink || io(() => Deno.realPathSync(path)) !== path) {
        throw new IoError("not a plain directory");
      }
    }
  }

  #ownedFiles(account: ProviderAccount): string[] {
    this.#checkDirectory();
    const paths: string[] = [];
    for (const item of this.#files.list(this.#directory)) {
      if (this.#directory !== dirname(normalize(resolve(item)))) throw new IoError("outside the directory");
      if (owned(basename(item), account)) paths.push(item);
    }
    return paths;
  }

  #readBytes(path: string): Uint8Array {
    this.#checkDirectory();
    const attributes = io(() => Deno.lstatSync(path));
    if (!attributes.isFile || attributes.size > MAX_BYTES) throw new IoError("not a record");
    const bytes = io(() => Deno.readFileSync(path));
    if (bytes.length > MAX_BYTES) throw new IoError("too large");
    return bytes;
  }

  #deleteFile(path: string): void {
    this.#checkDirectory();
    try {
      // Unlinks a symlink itself, never its target. Directories are refused.
      const attributes = io(() => Deno.lstatSync(path));
      if (!attributes.isFile && !attributes.isSymlink) throw new IoError("not a file");
      io(() => Deno.removeSync(path));
    } catch (e) {
      if (!(e instanceof NoSuchFile)) throw e; // already absent is safe
    }
  }

  protected override deleteDisk(account: ProviderAccount): void {
    try {
      for (const path of this.#ownedFiles(account)) this.#deleteFile(path);
    } catch (e) {
      if (!(e instanceof NoSuchFile)) throw e; // a missing dedicated directory contains no retained data
    }
    for (const name of [...this.#discarded.keys()]) if (owned(name, account)) this.#discarded.delete(name);
  }

  protected override pruneDisk(policy: CompositionPersistencePolicy): void {
    for (const path of this.#ownedFiles(policy.account)) {
      const name = basename(path);
      let status: CacheStatus = "DISCARDED";
      try {
        if (name.endsWith(EVIDENCE_EXTENSION)) {
          const stored = decodeEvidence(this.#readBytes(path));
          if (!sameAccount(stored.account, policy.account) || evidenceFilename(policy.account, stored.key) !== name) {
            throw new IoError("foreign record");
          }
          if (!this.expired(stored.storedAt, policy)) continue;
          this.#deleteFile(path);
          continue;
        }
        if (name.endsWith(ABSENCE_EXTENSION)) {
          const stored = decodeAbsence(this.#readBytes(path));
          if (!sameAccount(stored.account, policy.account) || absenceFilename(policy.account, stored.key) !== name) {
            throw new IoError("foreign record");
          }
          if (!this.expired(stored.storedAt, policy)) continue;
          this.#deleteFile(path);
          continue;
        }
        const source = decode(this.#readBytes(path));
        if (
          !sameAccount(source.provenance.source, policy.account) ||
          filename(policy.account, source.provenance.fund) !== name || validate(source) == null
        ) {
          throw new IoError("foreign or unusable record");
        }
        if (!this.expired(source, policy)) continue;
        status = "EXPIRED";
      } catch (e) {
        // Includes interrupted staging, corrupt/incompatible records and links.
        if (!(e instanceof IoError)) throw e;
      }
      this.#deleteFile(path);
      this.#discarded.set(name, status);
    }
  }

  protected override readDisk(account: ProviderAccount, fund: CompositionInstrument): Snapshot {
    const name = filename(account, fund);
    const path = join(this.#directory, name);
    try {
      const source = decode(this.#readBytes(path));
      const validation = validate(source);
      if (
        !sameAccount(source.provenance.source, account) ||
        !sameIdentifiers(source.provenance.fund.identifiers, fund.identifiers) || validation == null
      ) {
        throw new IoError("foreign or unusable record");
      }
      return { usableComposition: validation, latestAttempt: null, state: "PERSISTENT", cacheStatus: "AVAILABLE" };
    } catch (e) {
      if (e instanceof NoSuchFile) {
        return {
          usableComposition: null,
          latestAttempt: null,
          state: "PERSISTENT",
          cacheStatus: this.#discarded.get(name) ?? "MISS",
        };
      }
      if (!(e instanceof IoError)) throw e;
      this.#deleteFile(path);
      return { usableComposition: null, latestAttempt: null, state: "PERSISTENT", cacheStatus: "DISCARDED" };
    }
  }

  protected override writeDisk(composition: FundComposition, policy: CompositionPersistencePolicy): void {
    const bytes = encode(composition);
    const account = composition.provenance.source;
    const destination = join(this.#directory, filename(account, composition.provenance.fund));
    if (this.#publish(bytes, account, destination, !this.expired(composition, policy))) {
      this.#discarded.delete(basename(destination));
    }
  }

  protected override readEvidenceDisk(
    account: ProviderAccount,
    identifiers: Readonly<Record<string, string>>,
    policy: CompositionPersistencePolicy,
  ): readonly InstrumentEvidence[] | null {
    const path = join(this.#directory, evidenceFilename(account, identifiers));
    try {
      const stored = decodeEvidence(this.#readBytes(path));
      if (!sameAccount(stored.account, account) || !sameIdentifiers(stored.key, identifiers)) {
        throw new IoError("foreign record");
      }
      if (this.expired(stored.storedAt, policy)) {
        this.#deleteFile(path);
        return null;
      }
      return stored.evidence;
    } catch (e) {
      if (e instanceof NoSuchFile) return null;
      if (!(e instanceof IoError)) throw e;
      // Corrupt or incompatible records are dropped and fetched again.
      this.#deleteFile(path);
      return null;
    }
  }

  protected override writeEvidenceDisk(
    account: ProviderAccount,
    identifiers: Readonly<Record<string, string>>,
    evidence: readonly InstrumentEvidence[],
    _policy: CompositionPersistencePolicy,
  ): void {
    const bytes = encodeEvidence({ account, key: identifiers, storedAt: instantOfMillis(this.now()), evidence });
    this.#publish(bytes, account, join(this.#directory, evidenceFilename(account, identifiers)), true);
  }

  protected override readNoCompositionDisk(
    account: ProviderAccount,
    identifiers: Readonly<Record<string, string>>,
    policy: CompositionPersistencePolicy,
  ): NoComposition | null {
    const path = join(this.#directory, absenceFilename(account, identifiers));
    try {
      const stored = decodeAbsence(this.#readBytes(path));
      if (!sameAccount(stored.account, account) || !sameIdentifiers(stored.key, identifiers)) {
        throw new IoError("foreign record");
      }
      if (this.expired(stored.storedAt, policy)) {
        this.#deleteFile(path);
        return null;
      }
      return { storedAt: stored.storedAt, status: stored.status };
    } catch (e) {
      if (e instanceof NoSuchFile) return null;
      if (!(e instanceof IoError)) throw e;
      // Corrupt or incompatible records are dropped and asked again.
      this.#deleteFile(path);
      return null;
    }
  }

  protected override writeNoCompositionDisk(
    account: ProviderAccount,
    identifiers: Readonly<Record<string, string>>,
    status: "UNAVAILABLE" | "UNSUPPORTED",
    _policy: CompositionPersistencePolicy,
  ): void {
    const bytes = encodeAbsence({ account, key: identifiers, storedAt: instantOfMillis(this.now()), status });
    this.#publish(bytes, account, join(this.#directory, absenceFilename(account, identifiers)), true);
  }

  /** Stages the record privately and publishes it atomically; returns whether it was published. */
  #publish(bytes: Uint8Array, account: ProviderAccount, destination: string, retained: boolean): boolean {
    const staging = join(this.#directory, prefix(account) + crypto.randomUUID() + ".pending");
    let created = false;
    this.#checkDirectory();
    try {
      const mode = this.#files.supportsPosix(this.#directory) ? 0o600 : undefined;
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
      this.#checkDirectory();
      // Retention is rechecked immediately before atomic publication as well.
      if (!retained) return false;
      this.#files.atomicReplace(staging, destination);
      return true;
    } finally {
      if (created) this.#deleteFile(staging);
    }
  }
}

/** Path.toAbsolutePath: relative to the working directory. */
function resolveAbsolute(path: string): string {
  return stripTrailingSeparators(isAbsolute(path) ? path : join(Deno.cwd(), path));
}

/** Path.normalize, with no trailing separator as a Java path has none. */
function normalizeDirectory(path: string): string {
  return stripTrailingSeparators(normalize(path));
}

function stripTrailingSeparators(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}
