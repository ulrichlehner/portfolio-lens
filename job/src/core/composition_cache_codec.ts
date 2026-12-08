// Port of io.portfoliolens.core.CompositionCacheCodec: bounded model-only format. No object deserialization or raw
// responses. The bytes are the public interface of the cache directory: this port reads and writes the same bytes as
// the Java code (big-endian integers as java.io.DataOutputStream writes them, length-prefixed UTF-8 text, a SHA-256
// digest at the end), so each of the two can read the cache of the other.
import { createHash } from "node:crypto";
import { IoError } from "../http/io_error.ts";
import { parseDate, parseInstant } from "./dates.ts";
import {
  type Completeness,
  type Constituent,
  type Denominator,
  type ExposureBasis,
  type FundComposition,
  type ProviderAccount,
  providerAccount,
} from "./composition.ts";
import type { CompositionInstrument } from "./composition_instrument.ts";
import {
  isUsable,
  validate as validateComposition,
  validateArithmetic,
  type ValidationResult,
} from "./composition_validator.ts";
import { parseBigDecimal } from "./decimal.ts";
import {
  type Assertion,
  type Identifier,
  identifier as makeIdentifier,
  type InstrumentEvidence,
  instrumentEvidence,
  type Provenance,
  provenance as makeProvenance,
} from "./instrument_evidence.ts";
import type { AssetType } from "./instrument_kind.ts";

export const MAX_BYTES = 8 * 1024 * 1024;
const SCHEMA_VERSION = 1;
const VALIDATION_VERSION = 1;
const EVIDENCE_SCHEMA_VERSION = 1;
const ABSENCE_SCHEMA_VERSION = 1;
const MAX_EVIDENCE = 8;
const MAX_ROWS = 10000;
const MAX_TEXT_BYTES = 4096;

const DENOMINATORS: readonly Denominator[] = ["TOTAL_FUND_NAV", "REPORTED_HOLDINGS", "UNKNOWN"];
const EXPOSURE_BASES: readonly ExposureBasis[] = [
  "PHYSICAL_HOLDINGS",
  "SYNTHETIC_COLLATERAL",
  "DERIVATIVE_EXPOSURE",
  "UNKNOWN",
];
const COMPLETENESS: readonly Completeness[] = ["COMPLETE", "PARTIAL", "UNKNOWN"];
const ASSET_TYPES: readonly AssetType[] = ["FUND", "EQUITY", "DEPOSITARY_RECEIPT", "CASH", "OTHER_NON_EQUITY"];

/** Classification answer for one identifier key; an empty list is a stored "no answer". */
export interface StoredEvidence {
  readonly account: ProviderAccount;
  readonly key: Readonly<Record<string, string>>;
  /** ISO instant. */
  readonly storedAt: string;
  readonly evidence: readonly InstrumentEvidence[];
}

/** A provider answer without composition (unavailable or unsupported) for one fund identifier map. */
export interface StoredAbsence {
  readonly account: ProviderAccount;
  readonly key: Readonly<Record<string, string>>;
  readonly storedAt: string;
  readonly status: "UNAVAILABLE" | "UNSUPPORTED";
}

/** The failure of a record: Java's bare IOException. */
const bad = () => new IoError("unusable record");

const ENCODER = new TextEncoder();
// ignoreBOM keeps a leading U+FEFF in the text, as `new String(bytes, UTF_8)` does
const DECODER = new TextDecoder("utf-8", { ignoreBOM: true });

/** java.io.DataOutputStream over a growing buffer. */
class Out {
  #chunks: Uint8Array[] = [];
  size = 0;

  int(value: number) {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setInt32(0, value);
    this.raw(bytes);
  }

  boolean(value: boolean) {
    this.raw(Uint8Array.of(value ? 1 : 0));
  }

  raw(bytes: Uint8Array) {
    this.#chunks.push(bytes);
    this.size += bytes.length;
  }

  bytes(): Uint8Array {
    const all = new Uint8Array(this.size);
    let at = 0;
    for (const chunk of this.#chunks) {
      all.set(chunk, at);
      at += chunk.length;
    }
    return all;
  }
}

/** java.io.DataInputStream over a byte array: a read beyond the end is an IoError (EOFException). */
class In {
  #at = 0;
  constructor(readonly bytes: Uint8Array) {}

  int(): number {
    if (this.#at + 4 > this.bytes.length) throw bad();
    const value = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.#at, 4).getInt32(0);
    this.#at += 4;
    return value;
  }

  boolean(): boolean {
    if (this.#at >= this.bytes.length) throw bad();
    return this.bytes[this.#at++] !== 0;
  }

  /** readNBytes: fewer bytes than asked when the end comes first. */
  take(size: number): Uint8Array {
    const part = this.bytes.subarray(this.#at, Math.min(this.#at + size, this.bytes.length));
    this.#at += part.length;
    return part;
  }

  available(): number {
    return this.bytes.length - this.#at;
  }
}

const equalBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((value, i) => value === b[i]);

/**
 * The provider weights are checked as the store needs them: a composition that cannot be encoded within the bounds, has
 * an unreadable or extreme weight, or no row, is unusable. Null where it is.
 */
export function validate(source: FundComposition): ValidationResult | null {
  try {
    if (source.constituents.length === 0) return null;
    // Apply the same serialization/resource bounds in BOTH modes.
    encode(source);
    for (const row of source.constituents) {
      const text = row.weight ?? "";
      if (text.length > 128) return null;
      if (parseBigDecimal(text) == null) return null; // NumberFormatException
      const [precision, scale] = precisionAndScale(text);
      if (precision > 128 || Math.abs(scale) > 10000) return null;
    }
    let result = validateComposition(source);
    // Provider weights without declared allocation semantics are kept as well; semanticsVerified keeps them unverified
    // after a restart.
    if (!isUsable(result)) result = validateArithmetic(source);
    return isUsable(result) ? result : null;
  } catch (e) {
    if (e instanceof IoError || e instanceof RangeError) return null;
    throw e;
  }
}

/** BigDecimal.precision() and scale() of a text that parseBigDecimal accepts. */
function precisionAndScale(text: string): [number, number] {
  const match = /^[+-]?(\d*)\.?(\d*)(?:[eE]([+-]?\d+))?$/.exec(text)!;
  const digits = (match[1] + match[2]).replace(/^0+/, "");
  const exponent = match[3] == null ? 0 : Number(match[3]);
  return [Math.max(1, digits.length), match[2].length - exponent];
}

export function digest(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(createHash("sha256").update(bytes).digest());
}

export function encode(source: FundComposition): Uint8Array {
  const out = new Out();
  out.int(SCHEMA_VERSION);
  out.int(VALIDATION_VERSION);
  text(out, source.provenance.source.providerId);
  text(out, source.provenance.source.accountId);
  writeInstrument(out, source.provenance.fund);
  text(out, source.provenance.retrievedAt);
  text(out, source.provenance.providerRefreshedAt ?? "");
  text(out, source.provenance.holdingsEffectiveDate ?? "");
  text(out, source.denominator);
  text(out, source.exposureBasis);
  text(out, source.completeness);
  count(source.constituents.length, MAX_ROWS);
  out.int(source.constituents.length);
  for (const row of source.constituents) {
    writeInstrument(out, row.instrument);
    out.boolean(row.weight != null);
    if (row.weight != null) text(out, row.weight);
    if (out.size > MAX_BYTES - 32) throw bad();
  }
  return sealed(out, true);
}

/** The body followed by its digest. */
function sealed(out: Out, bounded: boolean): Uint8Array {
  const body = out.bytes();
  out.raw(digest(body));
  if (bounded && out.size > MAX_BYTES) throw bad();
  return out.bytes();
}

/** The body of a record whose size, digest and length are right; an IoError where one of them is not. */
function opened(bytes: Uint8Array): In {
  if (bytes.length < 40 || bytes.length > MAX_BYTES) throw bad();
  const body = bytes.slice(0, bytes.length - 32);
  if (!equalBytes(digest(body), bytes.slice(body.length))) throw bad();
  return new In(body);
}

/** Runs a decoder; where it fails in any way (Java: a RuntimeException), the record is unusable. */
function guarded<T>(decoder: () => T): T {
  try {
    return decoder();
  } catch {
    throw bad();
  }
}

export function decode(bytes: Uint8Array): FundComposition {
  const input = opened(bytes);
  return guarded(() => {
    if (input.int() !== SCHEMA_VERSION || input.int() !== VALIDATION_VERSION) throw bad();
    const account = providerAccount(readText(input), readText(input));
    const fund = readInstrument(input);
    const retrieved = instant(readText(input));
    const refreshed = readText(input);
    const effective = readText(input);
    const provenance = {
      source: account,
      fund,
      retrievedAt: retrieved,
      providerRefreshedAt: refreshed === "" ? null : instant(refreshed),
      holdingsEffectiveDate: effective === "" ? null : date(effective),
    };
    const denominator = valueOf(DENOMINATORS, readText(input));
    const basis = valueOf(EXPOSURE_BASES, readText(input));
    const completeness = valueOf(COMPLETENESS, readText(input));
    const size = count(input.int(), MAX_ROWS);
    const rows: Constituent[] = [];
    for (let index = 0; index < size; index++) {
      const instrument = readInstrument(input);
      rows.push({ instrument, weight: input.boolean() ? readText(input) : null });
    }
    if (input.available() !== 0) throw bad();
    return { provenance, denominator, exposureBasis: basis, completeness, constituents: rows };
  });
}

/** Instant.parse, and its text as Instant.toString writes it. */
function instant(value: string): string {
  const parsed = parseInstant(value);
  if (parsed == null) throw bad();
  return parsed;
}

function date(value: string): string {
  const parsed = parseDate(value);
  if (parsed == null) throw bad();
  return parsed;
}

/** Enum.valueOf. */
function valueOf<T extends string>(values: readonly T[], name: string): T {
  const found = values.find((value) => value === name);
  if (found == null) throw bad();
  return found;
}

function writeInstrument(out: Out, instrument: CompositionInstrument) {
  text(out, instrument.label);
  writeIdentifiers(out, instrument.identifiers);
}

/** The identifiers in the order of their keys (Java TreeMap: UTF-16 code unit order, which `sort` uses as well). */
function sortedEntries(values: Readonly<Record<string, string>>): [string, string][] {
  return Object.entries(values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function writeIdentifiers(out: Out, values: Readonly<Record<string, string>>) {
  const entries = sortedEntries(values);
  count(entries.length, 32);
  out.int(entries.length);
  for (const [key, value] of entries) {
    text(out, key);
    text(out, value);
  }
}

function readInstrument(input: In): CompositionInstrument {
  const label = readText(input);
  return { label, identifiers: readIdentifiers(input) };
}

function readIdentifiers(input: In): Record<string, string> {
  const size = count(input.int(), 32);
  const identifiers = new Map<string, string>();
  for (let index = 0; index < size; index++) {
    const key = readText(input);
    const value = readText(input);
    if (identifiers.has(key)) throw bad();
    identifiers.set(key, value);
  }
  return Object.fromEntries(identifiers);
}

export function encodeEvidence(stored: StoredEvidence): Uint8Array {
  const out = new Out();
  out.int(EVIDENCE_SCHEMA_VERSION);
  text(out, stored.account.providerId);
  text(out, stored.account.accountId);
  writeIdentifiers(out, stored.key);
  text(out, stored.storedAt);
  count(stored.evidence.length, MAX_EVIDENCE);
  out.int(stored.evidence.length);
  for (const item of stored.evidence) {
    writeIdentifiers(out, item.identifiers);
    writeIdentifier(out, item.identity.value);
    writeProvenance(out, item.identity.provenance);
    out.boolean(item.classification != null);
    if (item.classification != null) {
      text(out, item.classification.value);
      writeProvenance(out, item.classification.provenance);
    }
    out.boolean(item.company != null);
    if (item.company != null) {
      writeIdentifier(out, item.company.value);
      writeProvenance(out, item.company.provenance);
    }
  }
  return sealed(out, true);
}

export function decodeEvidence(bytes: Uint8Array): StoredEvidence {
  const input = opened(bytes);
  return guarded(() => {
    if (input.int() !== EVIDENCE_SCHEMA_VERSION) throw bad();
    const account = providerAccount(readText(input), readText(input));
    const key = readIdentifiers(input);
    const storedAt = instant(readText(input));
    const size = count(input.int(), MAX_EVIDENCE);
    const list: InstrumentEvidence[] = [];
    for (let index = 0; index < size; index++) {
      const identifiers = readIdentifiers(input);
      const identity: Assertion<Identifier> = { value: readIdentifier(input), provenance: readProvenance(input) };
      let classification: Assertion<AssetType> | null = null;
      if (input.boolean()) {
        classification = { value: valueOf(ASSET_TYPES, readText(input)), provenance: readProvenance(input) };
      }
      let company: Assertion<Identifier> | null = null;
      if (input.boolean()) company = { value: readIdentifier(input), provenance: readProvenance(input) };
      list.push(instrumentEvidence(identifiers, identity, classification, company));
    }
    if (input.available() !== 0) throw bad();
    return { account, key, storedAt, evidence: list };
  });
}

export function encodeAbsence(stored: StoredAbsence): Uint8Array {
  if (stored.status !== "UNAVAILABLE" && stored.status !== "UNSUPPORTED") throw bad();
  const out = new Out();
  out.int(ABSENCE_SCHEMA_VERSION);
  text(out, stored.account.providerId);
  text(out, stored.account.accountId);
  writeIdentifiers(out, stored.key);
  text(out, stored.storedAt);
  text(out, stored.status);
  return sealed(out, false);
}

export function decodeAbsence(bytes: Uint8Array): StoredAbsence {
  const input = opened(bytes);
  return guarded(() => {
    if (input.int() !== ABSENCE_SCHEMA_VERSION) throw bad();
    const account = providerAccount(readText(input), readText(input));
    const key = readIdentifiers(input);
    const storedAt = instant(readText(input));
    const status = valueOf(
      [
        "RECEIVED",
        "UNAVAILABLE",
        "UNSUPPORTED",
        "MALFORMED_RESPONSE",
        "RATE_LIMITED",
        "AUTHENTICATION_FAILED",
        "ENTITLEMENT_FAILED",
        "FAILED",
        "CANCELLED",
      ] as const,
      readText(input),
    );
    if (input.available() !== 0 || (status !== "UNAVAILABLE" && status !== "UNSUPPORTED")) throw bad();
    return { account, key, storedAt, status };
  });
}

function writeIdentifier(out: Out, value: Identifier) {
  text(out, value.namespace);
  text(out, value.value);
}

function readIdentifier(input: In): Identifier {
  return makeIdentifier(readText(input), readText(input));
}

function writeProvenance(out: Out, value: Provenance) {
  text(out, value.source.providerId);
  text(out, value.source.accountId);
  text(out, value.reference);
  text(out, value.retrievedAt);
}

function readProvenance(input: In): Provenance {
  const source = providerAccount(readText(input), readText(input));
  const reference = readText(input);
  return makeProvenance(source, reference, instant(readText(input)));
}

function count(value: number, maximum: number): number {
  if (value < 0 || value > maximum) throw bad();
  return value;
}

function text(out: Out, value: string) {
  const bytes = ENCODER.encode(value);
  count(bytes.length, MAX_TEXT_BYTES);
  // a text with an unpaired surrogate does not survive UTF-8
  if (DECODER.decode(bytes) !== value) throw bad();
  out.int(bytes.length);
  out.raw(bytes);
}

function readText(input: In): string {
  const size = count(input.int(), MAX_TEXT_BYTES);
  const bytes = input.take(size);
  if (bytes.length !== size) throw bad();
  const value = DECODER.decode(bytes);
  if (!equalBytes(bytes, ENCODER.encode(value))) throw bad();
  return value;
}
