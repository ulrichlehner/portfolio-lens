// Port of InstrumentResolverTest: resolution from identifiers and evidence on invented instruments.
import {
  assert,
  assertEquals,
  assertFalse,
  assertNotEquals,
  assertRejects,
  assertStrictEquals,
  assertThrows,
} from "@std/assert";
import { providerAccount } from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import {
  type Identifier,
  identifier,
  type InstrumentEvidence,
  instrumentEvidence,
  type InstrumentResolution,
  type Provenance,
  provenance as provenanceOf,
} from "../../src/core/instrument_evidence.ts";
import type { AssetType } from "../../src/core/instrument_kind.ts";
import { indicatesNonCompany, resolve as resolveWith, resolveKnown } from "../../src/core/instrument_resolver.ts";
import { IoError } from "../../src/http/io_error.ts";

const provenance: Provenance = {
  source: providerAccount("synthetic", "test"),
  reference: "record",
  retrievedAt: "2026-01-02T12:00:00Z",
};

const instrument = (id: string): CompositionInstrument => ({
  label: "Ambiguous synthetic name",
  identifiers: { "synthetic:instrument": id },
});

function evidence(
  source: CompositionInstrument,
  identity: string,
  type: AssetType | null,
  company: string | null,
): InstrumentEvidence {
  return instrumentEvidence(
    source.identifiers,
    { value: identifier("synthetic:instrument", identity), provenance },
    type == null ? null : { value: type, provenance },
    company == null ? null : { value: identifier("synthetic:company", company), provenance },
  );
}

const noLookup = () => {
  throw new Error("No lookup permitted");
};

function resolve(source: CompositionInstrument, ...available: InstrumentEvidence[]): Promise<InstrumentResolution> {
  return resolveWith(source, available, noLookup, () => false);
}

const listed = (name: string): CompositionInstrument => ({ label: name, identifiers: { ISIN: "QS0000000017" } });
const answered = (...found: InstrumentEvidence[]) => () => Promise.resolve(found);

Deno.test("InstrumentResolverTest.testSameNameDoesNotMatchDifferentInstruments", async () => {
  const first = instrument("first");
  const second = instrument("second");
  const result = await resolve(first, evidence(second, "second", "EQUITY", "company"));

  assertEquals(first.label, second.label);
  assertEquals(result.state, "UNRESOLVED");
  assertEquals(result.reason, "MISSING_IDENTITY");
  assertEquals(result.lookupStatus, "BUDGET_EXHAUSTED");
  assertStrictEquals(result.source, first);
  assertEquals(result.evidence.length, 0);
});

Deno.test("InstrumentResolverTest.testMissingIdentifiersNeverUseLabelLookup", async () => {
  const source: CompositionInstrument = { label: "Ambiguous synthetic name", identifiers: {} };
  const result = await resolveWith(
    source,
    [evidence(instrument("first"), "first", "EQUITY", null)],
    () => {
      throw new Error("Names cannot establish identity");
    },
    () => {
      throw new Error("No budget needed without lookup identifiers");
    },
  );

  assertEquals(result.state, "UNRESOLVED");
  assertEquals(result.reason, "MISSING_IDENTIFIERS");
  assertEquals(result.lookupStatus, "NO_IDENTIFIERS");
  assertStrictEquals(result.source, source);
});

Deno.test("InstrumentResolverTest.testBlankIdentifiersRemainMissing", async () => {
  const result = await resolve({ label: "Synthetic", identifiers: { ISIN: " " } });
  assertEquals(result.reason, "MISSING_IDENTIFIERS");
});

Deno.test("InstrumentResolverTest.testIdentifiersAreScopedByNamespace", async () => {
  const source = instrument("first");
  const differentProvider: CompositionInstrument = {
    label: source.label,
    identifiers: { "other:instrument": "first" },
  };
  const result = await resolve(source, evidence(differentProvider, "first", "EQUITY", "issuer"));
  assertEquals(result.reason, "MISSING_IDENTITY");
});

Deno.test("InstrumentResolverTest.testIsinAndCompanyDoNotProveEquity", async () => {
  const source: CompositionInstrument = { label: "Synthetic identifier only", identifiers: { ISIN: "SYNTHETIC001" } };
  const result = await resolve(source, evidence(source, "first", null, "company"));

  assertEquals(result.state, "UNRESOLVED");
  assertEquals(result.reason, "UNKNOWN_CLASSIFICATION");
  assert(result.instrument != null);
  assert(result.classification == null);
  assert(result.company == null);
});

Deno.test("InstrumentResolverTest.testKnownEquityWithoutCompanyIsUngrouped", async () => {
  const source = instrument("first");
  const result = await resolve(source, evidence(source, "first", "EQUITY", null));

  assertEquals(result.state, "UNGROUPED_EQUITY");
  assertEquals(result.reason, "MISSING_COMPANY");
  assertEquals(result.classification, "EQUITY");
  assert(result.instrument != null);
  assert(result.company == null);
});

Deno.test("InstrumentResolverTest.testShareClassesRemainDistinctUntilExplicitCompanyEvidence", async () => {
  const first = instrument("class-a");
  const second = instrument("class-b");
  const ungrouped = await resolve(
    second,
    evidence(second, "class-b", "EQUITY", null),
    evidence(first, "class-a", "EQUITY", "issuer"),
  );
  assertEquals(ungrouped.state, "UNGROUPED_EQUITY");

  const firstGrouped = await resolve(first, evidence(first, "class-a", "EQUITY", "issuer"));
  const secondGrouped = await resolve(second, evidence(second, "class-b", "EQUITY", "issuer"));
  assertEquals(firstGrouped.state, "GROUPED_EQUITY");
  assertEquals(secondGrouped.state, "GROUPED_EQUITY");
  assertNotEquals(firstGrouped.instrument, secondGrouped.instrument);
  assertEquals(firstGrouped.company, secondGrouped.company);
});

Deno.test("InstrumentResolverTest.testDepositaryReceiptNeedsExplicitUnderlyingCompanyEvidence", async () => {
  const receipt = instrument("receipt");
  const share = instrument("ordinary-share");
  const ordinary = evidence(share, "ordinary-share", "EQUITY", "underlying-issuer");
  const ungrouped = await resolve(receipt, ordinary, evidence(receipt, "receipt", "DEPOSITARY_RECEIPT", null));
  assertEquals(ungrouped.state, "UNGROUPED_EQUITY");
  assertEquals(ungrouped.classification, "DEPOSITARY_RECEIPT");

  const grouped = await resolve(receipt, evidence(receipt, "receipt", "DEPOSITARY_RECEIPT", "underlying-issuer"));
  const direct = await resolve(share, ordinary);
  assertEquals(grouped.state, "GROUPED_EQUITY");
  assertNotEquals(direct.instrument, grouped.instrument);
  assertEquals(direct.company, grouped.company);
});

Deno.test("InstrumentResolverTest.testAmbiguousIdentityDoesNotChooseFirstCandidate", async () => {
  const source = instrument("alias");
  const result = await resolve(
    source,
    evidence(source, "first", "EQUITY", "issuer"),
    evidence(source, "second", "EQUITY", "issuer"),
  );

  assertEquals(result.state, "UNRESOLVED");
  assertEquals(result.reason, "AMBIGUOUS_IDENTITY");
  assertEquals(result.evidence.length, 2);
  assert(result.instrument == null);
  assertEquals(result.lookupStatus, "NOT_NEEDED");
});

Deno.test("InstrumentResolverTest.testConflictingAliasCannotBeIgnored", async () => {
  const source: CompositionInstrument = {
    label: "Synthetic",
    identifiers: { "synthetic:instrument": "alias", ISIN: "first" },
  };
  const conflicting = instrumentEvidence(
    { "synthetic:instrument": "alias", ISIN: "second" },
    { value: identifier("synthetic:instrument", "alias"), provenance },
    { value: "EQUITY", provenance },
    null,
  );

  assertEquals((await resolve(source, conflicting)).reason, "AMBIGUOUS_IDENTITY");
});

Deno.test("InstrumentResolverTest.testConflictingClassificationIsUnresolved", async () => {
  const source = instrument("first");
  const result = await resolve(
    source,
    evidence(source, "first", "EQUITY", "issuer"),
    evidence(source, "first", "FUND", null),
  );

  assertEquals(result.state, "UNRESOLVED");
  assertEquals(result.reason, "AMBIGUOUS_CLASSIFICATION");
  assert(result.company == null);
});

Deno.test("InstrumentResolverTest.testConflictingCompaniesLeaveKnownEquityUngrouped", async () => {
  const source = instrument("first");
  const result = await resolve(
    source,
    evidence(source, "first", "EQUITY", "first-issuer"),
    evidence(source, "first", "EQUITY", "second-issuer"),
  );

  assertEquals(result.state, "UNGROUPED_EQUITY");
  assertEquals(result.reason, "AMBIGUOUS_COMPANY");
  assert(result.instrument != null);
  assert(result.company == null);
  assertEquals(result.evidence.length, 2);
});

Deno.test("InstrumentResolverTest.testCashOtherAndNestedFundsAreDistinct", async () => {
  for (const type of ["CASH", "OTHER_NON_EQUITY", "FUND"] as AssetType[]) {
    const source = instrument(type);
    const result = await resolve(source, evidence(source, type, type, "not-an-equity-company"));
    assertEquals(result.state, type === "FUND" ? "FUND" : "CASH_OR_OTHER");
    assertEquals(result.classification, type);
    assert(result.company == null);
    assertEquals(result.lookupStatus, "NOT_NEEDED");
  }
});

Deno.test("InstrumentResolverTest.testOneBudgetAdmittedLookupCanResolveMissingIsinUsingProviderIdentifier", async () => {
  const source = instrument("provider-row");
  let calls = 0;
  let permits = 0;
  const mapping = evidence(source, "verified-instrument", "EQUITY", "issuer");
  const result = await resolveWith(source, [], (requested) => {
    assertStrictEquals(requested, source);
    calls++;
    return Promise.resolve([mapping]);
  }, () => {
    permits++;
    return true;
  });

  assertEquals(calls, 1);
  assertEquals(permits, 1);
  assertEquals(result.state, "GROUPED_EQUITY");
  assertEquals(result.lookupStatus, "ATTEMPTED");
  assertEquals(result.evidence, [mapping]);
});

Deno.test("InstrumentResolverTest.testLookupCanEnrichClassificationAndCompanyWithIndependentProvenance", async () => {
  const source = instrument("first");
  const initial = evidence(source, "first", null, null);
  const classificationSource: Provenance = {
    source: providerAccount("classifier", "test"),
    reference: "classification",
    retrievedAt: provenance.retrievedAt,
  };
  const companySource: Provenance = {
    source: providerAccount("mapper", "test"),
    reference: "company-mapping",
    retrievedAt: provenance.retrievedAt,
  };
  const enrichment = instrumentEvidence(
    source.identifiers,
    initial.identity,
    { value: "EQUITY", provenance: classificationSource },
    { value: identifier("synthetic:company", "issuer"), provenance: companySource },
  );
  const result = await resolveWith(source, [initial], answered(enrichment), () => true);

  assertEquals(result.state, "GROUPED_EQUITY");
  assertEquals(result.evidence, [initial, enrichment]);
  assertStrictEquals(result.evidence[1].classification!.provenance, classificationSource);
  assertStrictEquals(result.evidence[1].company!.provenance, companySource);
});

Deno.test("InstrumentResolverTest.testEmptyLookupDoesNotRetry", async () => {
  let calls = 0;
  const result = await resolveWith(instrument("missing"), [], () => {
    calls++;
    return Promise.resolve([]);
  }, () => true);

  assertEquals(calls, 1);
  assertEquals(result.state, "UNRESOLVED");
  assertEquals(result.reason, "MISSING_IDENTITY");
  assertEquals(result.lookupStatus, "ATTEMPTED");
});

Deno.test("InstrumentResolverTest.testAnsweredLookupWithoutClassificationAssumesCompanyOfIsin", async () => {
  const result = await resolveWith(listed("Synthetic Holdings Class H"), [], answered(), () => true);

  const isin: Identifier = identifier("ISIN", "QS0000000017");
  assertEquals(result.state, "GROUPED_EQUITY");
  assertEquals(result.reason, "ASSUMED_COMPANY");
  assertEquals(result.company, isin);
  assertEquals(result.instrument, isin);
  assertEquals(result.classification, "EQUITY");
  assertEquals(result.lookupStatus, "ATTEMPTED");
});

Deno.test("InstrumentResolverTest.testIdentityWithoutClassificationIsAssumedCompanyAfterLookup", async () => {
  const source = listed("Synthetic Industries ADR");
  const known = evidence(source, "first", null, null);
  const result = await resolveWith(source, [], answered(known), () => true);

  assertEquals(result.state, "GROUPED_EQUITY");
  assertEquals(result.reason, "ASSUMED_COMPANY");
  assertEquals(result.company, identifier("ISIN", "QS0000000017"));
  assertEquals(result.evidence, [known]);
});

Deno.test("InstrumentResolverTest.testNoCompanyIsAssumedWithoutAnsweredLookup", async () => {
  const source = listed("Synthetic Holdings");
  assertEquals((await resolve(source)).state, "UNRESOLVED");
  assertEquals((await resolve(source)).lookupStatus, "BUDGET_EXHAUSTED");

  const failed = await resolveWith(source, [], () => {
    throw new IoError("Synthetic failure");
  }, () => true);
  assertEquals(failed.state, "UNRESOLVED");
  assertEquals(failed.lookupStatus, "FAILED");

  // A runtime failure of the lookup is not an I/O failure and propagates.
  await assertRejects(() =>
    resolveWith(source, [], () => {
      throw new Error("Synthetic bug");
    }, () => true)
  );

  const withoutIsin = await resolveWith(
    { label: "Synthetic Holdings", identifiers: { "synthetic:instrument": "first" } },
    [],
    answered(),
    () => true,
  );
  assertEquals(withoutIsin.state, "UNRESOLVED");
  assertEquals(withoutIsin.reason, "MISSING_IDENTITY");
});

Deno.test("InstrumentResolverTest.testClassifiedNonCompanyIsNeverAssumedCompany", async () => {
  const source = listed("Synthetic Holdings");
  const fund = evidence(source, "first", "FUND", null);
  const result = await resolveWith(source, [], answered(fund), () => true);
  assertEquals(result.state, "FUND");
});

Deno.test("InstrumentResolverTest.testNamesOfFundsCashBondsAndDerivativesAreNotAssumedCompanies", async () => {
  for (
    const name of [
      "Synthetic Core MSCI World UCITS ETF",
      "SYNTHETIC USD CASH",
      "Synthetic Money Market Fund",
      "SYNTH LIQUIDITY",
      "SYNTH USD LIQ",
      "US T-BILL 0% 01/2027",
      "Synthetic Treasury Bill",
      "UNITED STATES TREASURY 2.5% 2030",
      "SYNTH S&P500 EMINI FUT DEC26",
      "Synthetic Futures",
      "Synthetic Index Swap",
      "SYNTH EUR/USD FX FORWARD",
      "Synthetic Fonds",
      "Synthetic SICAV",
      "Synthetic REIT Trust Units",
      "Synthetic 4.0% Bond 2031",
      "Synthetic Gold ETC",
      "Synthetic Notes 2029",
      "Synthetic Index Options",
    ]
  ) {
    const result = await resolveWith(listed(name), [], answered(), () => true);
    assertEquals(result.state, "UNRESOLVED", name);
    assertEquals(result.reason, "MISSING_IDENTITY", name);
  }
});

Deno.test("InstrumentResolverTest.testCompanyNamesWithAmbiguousWordsAreStillAssumedCompanies", async () => {
  for (
    const name of [
      "Synthetic Trust Bank Corp",
      "Synthetic Treasury Wine Estates",
      "Synthetic Option Care",
      "Synthetic Future plc",
      "Synthetic Cashmere Holdings",
      "Synthetic Bondholder Services",
      "Synthetic Fundamental Data Inc",
      "Synthetic Indexing Systems",
      "Synthetic Notebook AG",
    ]
  ) {
    const result = await resolveWith(listed(name), [], answered(), () => true);
    assertEquals(result.reason, "ASSUMED_COMPANY", name);
  }
  assertFalse(indicatesNonCompany(null));
  assertFalse(indicatesNonCompany(""));
  assert(indicatesNonCompany("synthetic world ucits etf (acc)"));
});

Deno.test("InstrumentResolverTest.testFailedLookupPreservesUngroupedEvidence", async () => {
  const source = instrument("first");
  const initial = evidence(source, "first", "EQUITY", null);
  let calls = 0;
  const result = await resolveWith(source, [initial], () => {
    calls++;
    throw new IoError("Synthetic failure");
  }, () => true);

  assertEquals(calls, 1);
  assertEquals(result.state, "UNGROUPED_EQUITY");
  assertEquals(result.reason, "MISSING_COMPANY");
  assertEquals(result.lookupStatus, "FAILED");
  assertEquals(result.evidence, [initial]);
});

Deno.test("InstrumentResolverTest.testCompleteEvidenceDoesNotConsumeBudget", async () => {
  const source = instrument("first");
  const result = await resolveWith(source, [evidence(source, "first", "EQUITY", "issuer")], () => {
    throw new Error("Already resolved");
  }, () => {
    throw new Error("Already resolved");
  });
  assertEquals(result.lookupStatus, "NOT_NEEDED");
});

Deno.test("InstrumentResolverTest.testEvidenceAndResultsAreImmutableAndRejectEmptyAssertions", async () => {
  const source = instrument("first");
  const initial = evidence(source, "first", "EQUITY", "issuer");
  const supplied = [initial];
  const result = await resolveWith(source, supplied, answered(), () => false);
  supplied.length = 0;

  assertFalse(result.evidence.length === 0);
  // Java asserts the lists and maps are unmodifiable; TypeScript's readonly types rule out modifying them.
  assertThrows(() => identifier(" ", "value"), RangeError);
  assertThrows(() => provenanceOf(initial.identity.provenance.source, " ", "2026-01-02T12:00:00Z"), RangeError);
  // Java also rejects a null assertion provenance; TypeScript's types rule out null.
  assertThrows(() => instrumentEvidence({}, initial.identity, null, null), RangeError);
});

Deno.test("resolveKnown answers like resolve for a lookup that answers at once", async () => {
  const source = listed("Synthetic Holdings");
  const answer = [evidence(source, "known", "EQUITY", "known-company")];
  const known = resolveKnown(source, [], () => answer, () => true);
  assertEquals(known, await resolveWith(source, [], () => Promise.resolve(answer), () => true));
  assertEquals(resolveKnown(source, [], () => answer, () => false).lookupStatus, "BUDGET_EXHAUSTED");

  const failed = resolveKnown(source, [], () => {
    throw new IoError("Synthetic failure");
  }, () => true);
  assertEquals(failed.state, "UNRESOLVED");
  assertEquals(failed.lookupStatus, "FAILED");
  assertThrows(
    () =>
      resolveKnown(source, [], () => {
        throw new Error("Synthetic runtime failure");
      }, () => true),
    Error,
    "Synthetic runtime failure",
  );
});
