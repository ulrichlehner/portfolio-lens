// The cache directory is public interface: the Java store and the TypeScript store read each other's files. The Java
// test CompositionCacheFixtureTest records what the Java store writes for synthetic data in
// src/test/resources/recorded/cache/ (as hex text). The tests here read those files with the TypeScript store and write the same
// data with it, byte for byte.
import { assert, assertEquals, assertNotEquals } from "@std/assert";
import { type FundComposition, providerAccount } from "../../src/core/composition.ts";
import { decode, decodeAbsence, decodeEvidence } from "../../src/core/composition_cache_codec.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { compositionPersistencePolicy } from "../../src/core/composition_persistence_policy.ts";
import { identifier, instrumentEvidence, provenance } from "../../src/core/instrument_evidence.ts";
import { VersionedCompositionStore } from "../../src/core/versioned_composition_store.ts";
import { HOUR, MutableClock } from "../support/mutable_clock.ts";
import { TempFolder } from "../support/temp_folder.ts";

const RECORDED = new URL("../../../src/test/resources/recorded/cache/", import.meta.url);
const START = "2026-01-01T12:00:00Z";
const ACCOUNT = providerAccount("synthetic", "local-test");
const FUND: CompositionInstrument = {
  label: "Synthetic fund",
  identifiers: { "synthetic:id": "fund", "isin": "XS0000000001" },
};
const EQUITY: CompositionInstrument = {
  label: "Synthetic Straße equity",
  identifiers: { "synthetic:id": "equity" },
};
const OTHER: CompositionInstrument = { label: "Synthetic other", identifiers: { "synthetic:id": "other" } };
const STOCK = { "synthetic:id": "stock" };
const POLICY = compositionPersistencePolicy(ACCOUNT, "PERMITTED", null);

// the data of the Java test, field for field
const COMPOSITION: FundComposition = {
  provenance: {
    source: ACCOUNT,
    fund: FUND,
    retrievedAt: START,
    providerRefreshedAt: "2026-01-01T11:50:00Z",
    holdingsEffectiveDate: "2025-12-20",
  },
  denominator: "TOTAL_FUND_NAV",
  exposureBasis: "PHYSICAL_HOLDINGS",
  completeness: "PARTIAL",
  constituents: [{ instrument: EQUITY, weight: "0.6" }, { instrument: OTHER, weight: "0.250000000000000001" }],
};

function evidence() {
  const origin = provenance(ACCOUNT, "synthetic-evidence", "2026-01-01T12:00:00.500Z");
  return instrumentEvidence(
    EQUITY.identifiers,
    { value: identifier("synthetic:id", "equity"), provenance: origin },
    { value: "EQUITY", provenance: origin },
    { value: identifier("company", "synthetic-company"), provenance: origin },
  );
}

/** The files of a directory by name. */
function filesOf(directory: string | URL): Map<string, Uint8Array> {
  const root = typeof directory === "string" ? directory : decodeURIComponent(directory.pathname);
  const out = new Map<string, Uint8Array>();
  for (const entry of [...Deno.readDirSync(root)].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    out.set(entry.name, Deno.readFileSync(`${root}/${entry.name}`));
  }
  return out;
}

/** The records of the Java store, kept as hex text (`<name>.hex`) because the privacy test reads every resource as text. */
function recordedFiles(): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  for (const [name, text] of filesOf(RECORDED)) {
    const digits = new TextDecoder().decode(text).trim();
    out.set(name.replace(/\.hex$/, ""), Uint8Array.from(digits.match(/../g) ?? [], (pair) => parseInt(pair, 16)));
  }
  return out;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

Deno.test("CompositionCacheFixtureTest.testRecordedCacheEqualsWhatTheStoreWrites", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const store = new VersionedCompositionStore(directory, new MutableClock(START).clock);
  try {
    store.configure(POLICY, null);
    store.complete(store.beginRefresh(ACCOUNT, FUND), {
      status: "RECEIVED",
      composition: COMPOSITION,
      retryAfter: null,
    });
    store.writeEvidence(ACCOUNT, EQUITY.identifiers, [evidence()], store.generation(ACCOUNT));
    store.writeEvidence(ACCOUNT, OTHER.identifiers, [], store.generation(ACCOUNT));
    store.writeNoComposition(ACCOUNT, STOCK, "UNSUPPORTED", store.generation(ACCOUNT));
  } finally {
    store.close();
  }
  const written = filesOf(directory);
  const recorded = recordedFiles();
  assertEquals(written.size, 4);
  assertEquals([...written.keys()], [...recorded.keys()]);
  for (const [name, bytes] of written) assertEquals(hex(bytes), hex(recorded.get(name)!), name);
  // the files are private to the user, like the Java store makes them
  if (Deno.build.os !== "windows") {
    for (const name of written.keys()) assertEquals(Deno.statSync(`${directory}/${name}`).mode! & 0o777, 0o600);
  }
});

Deno.test("cache compat: the store reads the cache that the Java store wrote, and leaves its files as they are", () => {
  using temporary = new TempFolder();
  const directory = temporary.newFolder();
  const recorded = recordedFiles();
  for (const [name, bytes] of recorded) Deno.writeFileSync(`${directory}/${name}`, bytes);

  // an hour later, like a restart
  const later = new MutableClock(START);
  later.advanceSeconds(HOUR);
  const restarted = new VersionedCompositionStore(directory, later.clock);
  try {
    restarted.configure(POLICY, null);
    const read = restarted.read(ACCOUNT, FUND);
    assertEquals(read.state, "PERSISTENT");
    assertEquals(read.cacheStatus, "AVAILABLE");
    assertEquals(read.usableComposition!.source, COMPOSITION);
    assert(read.usableComposition!.semanticsVerified);
    assertEquals(restarted.readEvidence(ACCOUNT, EQUITY.identifiers), [evidence()]);
    assertEquals(restarted.readEvidence(ACCOUNT, OTHER.identifiers), []);
    assertEquals(restarted.readNoComposition(ACCOUNT, STOCK), { storedAt: START, status: "UNSUPPORTED" });
    assertEquals(restarted.readNoComposition(ACCOUNT, EQUITY.identifiers), null);
  } finally {
    restarted.close();
  }
  // nothing was rewritten or removed
  const after = filesOf(directory);
  assertEquals([...after.keys()], [...recorded.keys()]);
  for (const [name, bytes] of after) assertEquals(hex(bytes), hex(recorded.get(name)!), name);
});

Deno.test("cache compat: the codecs read each recorded record on its own", () => {
  const recorded = recordedFiles();
  const byExtension = (extension: string) => [...recorded].filter(([name]) => name.endsWith(extension));
  assertEquals(byExtension(".composition").length, 1);
  assertEquals(decode(byExtension(".composition")[0][1]), COMPOSITION);
  const evidences = byExtension(".evidence").map(([, bytes]) => decodeEvidence(bytes));
  assertEquals(evidences.map((e) => e.evidence.length).sort(), [0, 1]);
  assertEquals(evidences.find((e) => e.evidence.length === 1)!.evidence[0], evidence());
  assertEquals(decodeAbsence(byExtension(".absent")[0][1]).status, "UNSUPPORTED");
  // a record of another account or fund is another file
  assertNotEquals(byExtension(".evidence")[0][0], byExtension(".evidence")[1][0]);
});
