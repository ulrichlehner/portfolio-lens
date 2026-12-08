// Port of LookThroughEngineTest: the look-through calculation on invented compositions. The Java maps keyed by records
// are keyed by `identifierKey`, `instrumentKey` and the uuid of a held instrument.
import { assert, assertEquals, assertFalse, assertStrictEquals } from "@std/assert";
import {
  type Completeness,
  type Constituent,
  type Denominator,
  type ExposureBasis,
  type FundComposition,
  providerAccount,
} from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { Dec } from "../../src/core/decimal.ts";
import type { HeldInstrument } from "../../src/core/held_instrument.ts";
import {
  type Identifier,
  identifier,
  instrumentEvidence,
  type InstrumentResolution,
  provenance as provenanceOf,
} from "../../src/core/instrument_evidence.ts";
import type { AssetType } from "../../src/core/instrument_kind.ts";
import { resolve } from "../../src/core/instrument_resolver.ts";
import { calculate as calculateLookThrough, NET_CASH_LABEL } from "../../src/core/look_through_engine.ts";
import {
  CATEGORIES,
  type Category,
  company as makeCompany,
  companyLabel,
  companyTotal,
  edgeProvenance,
  identifierKey,
  instrumentKey,
  isDirect,
  listingLabel,
  LookThroughResult,
} from "../../src/core/look_through_result.ts";
import { money } from "../../src/core/money.ts";
import { type Diagnostic, type Position, SecuritiesValuation } from "../../src/core/securities_valuation.ts";
import { assertDec } from "../support/decimal.ts";

const DATE = "2026-01-31";
const RETRIEVED = "2026-02-01T12:00:00Z";
const SOURCE = providerAccount("synthetic", "test");

const identity = (id: string): Identifier => identifier("synthetic:instrument", id);
const company = (id: string): Identifier => identifier("synthetic:company", id);

/** The state of one Java test instance: the maps and positions the helpers fill. */
class Fixture {
  readonly owned = new Map<string, InstrumentResolution>();
  readonly resolutions = new Map<string, InstrumentResolution>();
  readonly compositions = new Map<string, FundComposition>();
  readonly unverifiedCompositions = new Map<string, FundComposition>();
  readonly positions: Position[] = [];

  async instrument(
    id: string,
    type: AssetType | null,
    companyId: string | null,
    verifiedId = id,
  ): Promise<CompositionInstrument> {
    const instrument: CompositionInstrument = { label: "Synthetic " + id, identifiers: { "synthetic:instrument": id } };
    const provenance = provenanceOf(SOURCE, "record-" + id, RETRIEVED);
    const evidence = instrumentEvidence(
      instrument.identifiers,
      { value: identity(verifiedId), provenance },
      type == null ? null : { value: type, provenance },
      companyId == null ? null : { value: company(companyId), provenance },
    );
    this.resolutions.set(
      instrumentKey(instrument),
      await resolve(instrument, [evidence], () => {
        throw new Error("No network or enrichment during calculation");
      }, () => false),
    );
    return instrument;
  }

  holding(instrument: CompositionInstrument, amount: number): HeldInstrument {
    const security: HeldInstrument = {
      uuid: crypto.randomUUID(),
      name: "Owned synthetic",
      currencyCode: "EUR",
      identifiers: { "isin": "SYNTHETIC-NOT-AN-ISIN" },
    };
    this.positions.push({ security, shares: new Dec(1), value: money("EUR", amount) });
    this.owned.set(security.uuid, this.resolutions.get(instrumentKey(instrument))!);
    return security;
  }

  row(instrument: CompositionInstrument, weight: string): Constituent {
    return { instrument, weight };
  }

  composition(fund: CompositionInstrument, ...rows: Constituent[]): FundComposition {
    return this.compositionOf(fund, "TOTAL_FUND_NAV", "PHYSICAL_HOLDINGS", ...rows);
  }

  compositionOf(
    fund: CompositionInstrument,
    denominator: Denominator,
    basis: ExposureBasis,
    ...rows: Constituent[]
  ): FundComposition {
    const completeness: Completeness = "UNKNOWN";
    const result: FundComposition = {
      provenance: {
        source: SOURCE,
        fund,
        retrievedAt: RETRIEVED,
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator,
      exposureBasis: basis,
      completeness,
      constituents: rows,
    };
    this.compositions.set(identifierKey(this.resolutions.get(instrumentKey(fund))!.instrument!), result);
    return result;
  }

  valuation(diagnostics: readonly Diagnostic[]): SecuritiesValuation {
    const total = this.positions.reduce((sum, position) => sum + position.value.amount, 0);
    return new SecuritiesValuation(DATE, this.positions, diagnostics, money("EUR", total));
  }

  unverifiedComposition(fund: CompositionInstrument, ...rows: Constituent[]): FundComposition {
    const result: FundComposition = {
      provenance: {
        source: SOURCE,
        fund,
        retrievedAt: RETRIEVED,
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator: "UNKNOWN",
      exposureBasis: "UNKNOWN",
      completeness: "UNKNOWN",
      constituents: rows,
    };
    this.unverifiedCompositions.set(identifierKey(this.resolutions.get(instrumentKey(fund))!.instrument!), result);
    return result;
  }

  calculate(): LookThroughResult {
    return calculateLookThrough(
      this.valuation([]),
      this.owned,
      this.resolutions,
      this.compositions,
      this.unverifiedCompositions,
    );
  }

  /** Two funds, one with class A and one with class C shares of one company (change merge-share-classes). */
  async twoShareClasses(): Promise<LookThroughResult> {
    const classA = await this.instrument("class-a", "EQUITY", "class-a");
    const classC = await this.instrument("class-c", "EQUITY", "class-c");
    const other = await this.instrument("other", "EQUITY", "other");
    const first = await this.instrument("first-fund", "FUND", null);
    const second = await this.instrument("second-fund", "FUND", null);
    this.holding(first, 1000);
    this.holding(second, 1000);
    this.composition(first, this.row(classA, "0.6"), this.row(other, "0.4"));
    this.composition(second, this.row(classC, "0.4"), this.row(other, "0.6"));
    return this.calculate();
  }
}

const amount = (expected: string, actual: Dec) => assertDec(actual, expected);

function reconciles(result: LookThroughResult) {
  let total = new Dec(0);
  for (const category of CATEGORIES) total = total.plus(result.value(category));
  amount(String(result.valuation.valuedSubset.amount), total);
  amount(total.toFixed(), result.total());
}

const entities = (...pairs: [Identifier, string][]) =>
  new Map(pairs.map(([id, entity]) => [identifierKey(id), entity]));

/**
 * A fund whose identified holdings sum to 103% with -3% net cash in rows without identifier: companies get their real
 * values, net cash is its own negative category, and the holding still reconciles to its value.
 */
Deno.test("LookThroughEngineTest.testNetCashOfFundKeepsTheHoldingReconciled", async () => {
  const f = new Fixture();
  const a = await f.instrument("a", "EQUITY", "company-a");
  const b = await f.instrument("b", "EQUITY", "company-b");
  const fund = await f.instrument("cash-fund", "FUND", null);
  f.holding(fund, 10000);
  f.composition(
    fund,
    f.row(a, "0.6"),
    f.row(b, "0.43"),
    { instrument: { label: "USD CASH", identifiers: {} }, weight: "-0.035" },
    { instrument: { label: "EUR CASH", identifiers: {} }, weight: "0.005" },
  );

  const result = f.calculate();
  reconciles(result);
  amount("10300", result.value("COMPANY"));
  amount("-300", result.value("NET_CASH"));
  amount("0", result.value("UNRESOLVED"));
  amount("0", result.value("CASH_OR_OTHER"));
  assertEquals(result.companies.length, 2);
  const netCash = result.contributions.filter((c) => c.category === "NET_CASH");
  assertEquals(netCash.length, 1);
  assertEquals(netCash[0].reason, "NET_CASH_OF_FUNDS");
  assertEquals(netCash[0].instrument.label, NET_CASH_LABEL);
  assertFalse(isDirect(netCash[0]));
});

Deno.test("LookThroughEngineTest.testTwoShareClassesCountAsOneCompany", async () => {
  // spec "Two share classes": 600 of class A and 400 of class C linked to one legal entity
  const result = (await new Fixture().twoShareClasses()).merged(entities(
    [company("class-a"), "SYNTHETIC0000000000LEI"],
    [company("class-c"), "SYNTHETIC0000000000LEI"],
    [company("other"), "SYNTHETIC0000000001LEI"],
  ));
  reconciles(result);
  assertEquals(result.companies.length, 2);
  const merged = result.companies.find((c) => identifierKey(c.identity) === identifierKey(company("class-a")))!;
  amount("1000", companyTotal(merged));
  assertEquals(merged.listings, [company("class-a"), company("class-c")]);
  assertEquals(merged.contributions.length, 2);
  amount(
    "1000",
    companyTotal(result.companies.find((c) => identifierKey(c.identity) === identifierKey(company("other")))!),
  );
  assertEquals(result.companies[1].listings.length, 1);
});

Deno.test("LookThroughEngineTest.testLargestListingLeadsAndTotalsStay", async () => {
  // spec "Depositary receipt": the larger listing leads, whatever its order
  const before = await new Fixture().twoShareClasses();
  const result = before.merged(entities(
    [company("class-c"), "SYNTHETIC0000000000LEI"],
    [company("other"), "SYNTHETIC0000000000LEI"],
  ));
  assertEquals(result.companies.length, 2);
  const lead = result.companies.find((c) => c.listings.length === 2)!;
  assertEquals(lead.identity, company("other"));
  amount("1400", companyTotal(lead));
  amount(before.total().toFixed(), result.total());
  assertEquals(before.contributions, result.contributions);
});

Deno.test("LookThroughEngineTest.testNoRegisterLinkKeepsListingsApart", async () => {
  // spec "No register link": one of the two listings has no record
  const before = await new Fixture().twoShareClasses();
  const result = before.merged(entities([company("class-a"), "SYNTHETIC0000000000LEI"]));
  assertStrictEquals(result, before);
  assertEquals(result.companies.length, 3);
  assertStrictEquals(before.merged(new Map()), before);
});

Deno.test("LookThroughEngineTest.testNetCashBeyondTheLimitLeavesTheFundUnresolved", async () => {
  const f = new Fixture();
  const a = await f.instrument("a", "EQUITY", "company-a");
  const fund = await f.instrument("levered-fund", "FUND", null);
  f.holding(fund, 10000);
  f.composition(fund, f.row(a, "1.12"), { instrument: { label: "USD CASH", identifiers: {} }, weight: "-0.12" });

  const result = f.calculate();
  reconciles(result);
  amount("10000", result.value("UNRESOLVED"));
  amount("0", result.value("NET_CASH"));
  assert(result.companies.length === 0);
});

Deno.test("LookThroughEngineTest.testDirectAndTwoFundsOverlapPreservesDuplicateRowsWithoutParentDoubleCount", async () => {
  const f = new Fixture();
  const direct = await f.instrument("direct-class", "EQUITY", "issuer");
  const otherClass = await f.instrument("other-class", "EQUITY", "issuer");
  const first = await f.instrument("first-fund", "FUND", null);
  const second = await f.instrument("second-fund", "FUND", null);
  const directSecurity = f.holding(direct, 6000);
  f.holding(first, 2000);
  f.holding(second, 2000);
  const duplicate = f.row(otherClass, "0.25");
  const firstSnapshot = f.composition(first, duplicate, duplicate, f.row(direct, "0.5"));
  const secondSnapshot = f.composition(second, f.row(otherClass, "1"));

  const result = f.calculate();

  reconciles(result);
  assertEquals(result.companies.length, 1);
  const issuer = result.companies[0];
  amount("6000", issuer.direct);
  amount("4000", issuer.indirect);
  amount("10000", companyTotal(issuer));
  assertEquals(issuer.contributions.length, 5);
  assertStrictEquals(issuer.contributions[0].origin.security, directSecurity);
  assert(isDirect(issuer.contributions[0]));
  const firstPath = issuer.contributions[1].path;
  const duplicatePath = issuer.contributions[2].path;
  assertEquals(firstPath[0].sourceIndex, 0);
  assertEquals(duplicatePath[0].sourceIndex, 1);
  assertStrictEquals(firstPath[0].composition.source, firstSnapshot);
  assertStrictEquals(issuer.contributions[4].path[0].composition.source, secondSnapshot);
  assertEquals(edgeProvenance(firstPath[0]).holdingsEffectiveDate, null);
  assertEquals(edgeProvenance(firstPath[0]).providerRefreshedAt, null);
  assertEquals(firstPath[0].composition.source.completeness, "UNKNOWN");
  amount("0", result.value("UNRESOLVED"));
  assertEquals(directSecurity.name, "Owned synthetic");
  assertEquals(directSecurity.identifiers["isin"], "SYNTHETIC-NOT-AN-ISIN");
  // the immutability assertions (UnsupportedOperationException on clear) have no TypeScript counterpart
});

Deno.test("LookThroughEngineTest.testSpecificationSixtyDirectFortyHalfValidatedIsExactlyEightyTwenty", async () => {
  const f = new Fixture();
  const share = await f.instrument("share", "EQUITY", "issuer");
  const fund = await f.instrument("fund", "FUND", null);
  f.holding(share, 6000);
  f.holding(fund, 4000);
  f.composition(fund, f.row(share, "0.5"));

  const result = f.calculate();

  amount("8000", result.value("COMPANY"));
  amount("2000", result.value("UNRESOLVED"));
  assertEquals(result.denominator(), money("EUR", 10000));
  assertEquals(result.contributions[2].reason, "NAV_SHORTFALL");
  amount("0.5", result.contributions[2].composition!.shortfall!);
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testAllFourCategoriesAndUnknownTypesAndIdentities", async () => {
  const f = new Fixture();
  const fund = await f.instrument("fund", "FUND", null);
  const share = await f.instrument("share", "EQUITY", "issuer");
  const ungrouped = await f.instrument("ungrouped", "EQUITY", null);
  const cash = await f.instrument("cash", "CASH", null);
  const bond = await f.instrument("bond", "OTHER_NON_EQUITY", null);
  const unknown = await f.instrument("identifier-only", null, "not-evidence-of-equity");
  const unidentified: CompositionInstrument = { label: "Unidentified synthetic", identifiers: {} };
  f.resolutions.set(
    instrumentKey(unidentified),
    await resolve(unidentified, [], () => Promise.resolve([]), () => false),
  );
  f.holding(fund, 10000);
  f.composition(
    fund,
    f.row(share, "0.2"),
    f.row(ungrouped, "0.2"),
    f.row(cash, "0.1"),
    f.row(bond, "0.1"),
    f.row(unknown, "0.2"),
    f.row(unidentified, "0.1"),
  );

  const result = f.calculate();

  amount("2000", result.value("COMPANY"));
  amount("2000", result.value("UNGROUPED_EQUITY"));
  amount("2000", result.value("CASH_OR_OTHER"));
  amount("4000", result.value("UNRESOLVED"));
  assertEquals(result.contributions[4].resolution!.reason, "UNKNOWN_CLASSIFICATION");
  assertEquals(result.contributions[5].resolution!.reason, "MISSING_IDENTIFIERS");
  assertEquals(result.contributions[5].instrument.label, unidentified.label);
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testMissingCompositionAndMissingPrecomputedResolutionRemainUnresolved", async () => {
  const f = new Fixture();
  const fund = await f.instrument("fund", "FUND", null);
  const share = await f.instrument("share", "EQUITY", "issuer");
  const missingSecurity = f.holding(share, 4000);
  f.owned.delete(missingSecurity.uuid);
  f.holding(fund, 6000);

  const result = f.calculate();

  amount("10000", result.value("UNRESOLVED"));
  assertEquals(result.contributions[0].reason, "MISSING_RESOLUTION");
  assertEquals(result.contributions[1].reason, "MISSING_COMPOSITION");
  assert(result.companies.length === 0);
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testUnusableSnapshotsKeepEntireValueAndDiagnosticsWithoutInventedShortfall", async () => {
  const f = new Fixture();
  const fund = await f.instrument("fund", "FUND", null);
  const share = await f.instrument("share", "EQUITY", "issuer");
  f.holding(fund, 10000);
  const unusable = [
    f.compositionOf(fund, "UNKNOWN", "PHYSICAL_HOLDINGS", f.row(share, "1")),
    f.compositionOf(fund, "REPORTED_HOLDINGS", "PHYSICAL_HOLDINGS", f.row(share, "1")),
    f.compositionOf(fund, "TOTAL_FUND_NAV", "SYNTHETIC_COLLATERAL", f.row(share, "1")),
    f.compositionOf(fund, "TOTAL_FUND_NAV", "UNKNOWN", f.row(share, "1")),
    f.composition(fund, f.row(share, "1.01")),
    f.composition(fund, f.row(share, "-0.1")),
    f.composition(fund, f.row(share, "NaN")),
  ];

  for (const snapshot of unusable) {
    f.compositions.set(identifierKey(identity("fund")), snapshot);
    const result = f.calculate();
    amount("10000", result.value("UNRESOLVED"));
    assertEquals(result.contributions.length, 1);
    const contribution = result.contributions[0];
    assertEquals(contribution.reason, "UNUSABLE_COMPOSITION");
    const validation = contribution.composition!;
    assertStrictEquals(validation.source, snapshot);
    assertFalse(validation.diagnostics.length === 0);
    assert(validation.shortfall == null);
    assert(result.companies.length === 0);
    reconciles(result);
  }
});

Deno.test("LookThroughEngineTest.testTinyShortfallIsNotRoundedAwayAndWeightsAreNotNormalized", async () => {
  const f = new Fixture();
  const fund = await f.instrument("fund", "FUND", null);
  const share = await f.instrument("share", "EQUITY", "issuer");
  f.holding(fund, 1);
  f.composition(fund, f.row(share, "0.999999999999999999999999999999"));

  const result = f.calculate();

  amount("0.000000000000000000000000000001", result.value("UNRESOLVED"));
  amount("0.999999999999999999999999999999", result.value("COMPANY"));
  assertEquals(result.contributions.length, 2);
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testNestedUnusableFundAndMissingRowResolutionOnlyAffectTheirBranches", async () => {
  const f = new Fixture();
  const root = await f.instrument("root", "FUND", null);
  const child = await f.instrument("synthetic-child", "FUND", null);
  const share = await f.instrument("share", "EQUITY", "issuer");
  const missing: CompositionInstrument = { label: "Missing synthetic row", identifiers: {} };
  f.holding(root, 10000);
  f.composition(root, f.row(share, "0.5"), f.row(child, "0.3"), f.row(missing, "0.2"));
  f.compositionOf(child, "TOTAL_FUND_NAV", "SYNTHETIC_COLLATERAL", f.row(share, "1"));

  const result = f.calculate();

  amount("5000", result.value("COMPANY"));
  amount("5000", result.value("UNRESOLVED"));
  assertEquals(result.contributions[1].reason, "UNUSABLE_COMPOSITION");
  amount("3000", result.contributions[1].value);
  assertEquals(result.contributions[2].reason, "MISSING_RESOLUTION");
  assertEquals(result.contributions[2].instrument, missing);
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testEightEdgeLeafUsableNinthEdgeOnlyAffectedBranchUnresolved", async () => {
  const f = new Fixture();
  const share = await f.instrument("share", "EQUITY", "issuer");
  const funds: CompositionInstrument[] = [];
  for (let index = 0; index < 9; index++) funds.push(await f.instrument("fund-" + index, "FUND", null));
  f.holding(funds[0], 10000);
  for (let index = 0; index < 7; index++) f.composition(funds[index], f.row(funds[index + 1], "1"));
  f.composition(funds[7], f.row(share, "0.6"), f.row(funds[8], "0.4"));
  f.composition(funds[8], f.row(share, "1"));

  const result = f.calculate();

  amount("6000", result.value("COMPANY"));
  amount("4000", result.value("UNRESOLVED"));
  assertEquals(result.contributions[0].path.length, 8);
  assertEquals(result.contributions[1].path.length, 8);
  assertEquals(result.contributions[1].reason, "DEPTH_LIMIT");
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testCyclesUseVerifiedIdentityAndOnlyStopCurrentBranch", async () => {
  const f = new Fixture();
  const root = await f.instrument("root", "FUND", null);
  const alias = await f.instrument("different-source-id", "FUND", null, "root");
  const child = await f.instrument("child", "FUND", null);
  const share = await f.instrument("share", "EQUITY", "issuer");
  f.holding(root, 10000);
  f.composition(root, f.row(child, "0.5"), f.row(share, "0.5"));
  f.composition(child, f.row(alias, "0.4"), f.row(share, "0.6"));

  const result = f.calculate();

  amount("8000", result.value("COMPANY"));
  amount("2000", result.value("UNRESOLVED"));
  assertEquals(result.contributions[0].reason, "CYCLE");
  assertEquals(result.contributions[0].instrument, alias);
  assertEquals(result.contributions[0].path.length, 2);
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testRepeatedNestedFundOnIndependentPathsAndOwnedPositionIsNotGlobalCycle", async () => {
  const f = new Fixture();
  const root = await f.instrument("root", "FUND", null);
  const child = await f.instrument("child", "FUND", null);
  const share = await f.instrument("share", "EQUITY", "issuer");
  f.holding(root, 6000);
  f.holding(child, 4000);
  f.composition(root, f.row(child, "0.4"), f.row(child, "0.6"));
  f.composition(child, f.row(share, "0.5"));

  const result = f.calculate();

  amount("5000", result.value("COMPANY"));
  amount("5000", result.value("UNRESOLVED"));
  assertEquals(result.companies[0].contributions.length, 3);
  amount("1200", result.companies[0].contributions[0].value);
  amount("1800", result.companies[0].contributions[1].value);
  amount("2000", result.companies[0].contributions[2].value);
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testSelectedSnapshotIsUsedWholeAndWrongFundCannotBeSubstituted", async () => {
  const f = new Fixture();
  const fund = await f.instrument("fund", "FUND", null);
  const other = await f.instrument("other-fund", "FUND", null);
  const share = await f.instrument("share", "EQUITY", "issuer");
  f.holding(fund, 10000);
  f.composition(fund, f.row(share, "0.8"));
  const selected: FundComposition = {
    provenance: {
      source: providerAccount("second-source", "test"),
      fund,
      retrievedAt: "2026-02-01T12:00:01Z",
      providerRefreshedAt: RETRIEVED,
      holdingsEffectiveDate: DATE,
    },
    denominator: "TOTAL_FUND_NAV",
    exposureBasis: "PHYSICAL_HOLDINGS",
    completeness: "PARTIAL",
    constituents: [f.row(share, "0.3")],
  };
  f.compositions.set(identifierKey(identity("fund")), selected);

  const result = f.calculate();

  amount("3000", result.value("COMPANY"));
  amount("7000", result.value("UNRESOLVED"));
  assertStrictEquals(edgeProvenance(result.contributions[0].path[0]), selected.provenance);
  assertEquals(edgeProvenance(result.contributions[0].path[0]).holdingsEffectiveDate, DATE);
  const wrongFund = f.composition(other, f.row(share, "1"));
  f.compositions.set(identifierKey(identity("fund")), wrongFund);
  const mismatch = f.calculate();
  amount("10000", mismatch.value("UNRESOLVED"));
  assertEquals(mismatch.contributions[0].reason, "COMPOSITION_IDENTITY_MISMATCH");
  reconciles(mismatch);
});

Deno.test("LookThroughEngineTest.testMissingValuationDenominatorAndExcludedShortAreRetained", async () => {
  const f = new Fixture();
  f.holding(await f.instrument("share", "EQUITY", "issuer"), 6000);
  const missing: HeldInstrument = {
    uuid: crypto.randomUUID(),
    name: "Missing synthetic",
    currencyCode: "USD",
    identifiers: {},
  };
  const shortPosition: HeldInstrument = {
    uuid: crypto.randomUUID(),
    name: "Short synthetic",
    currencyCode: "EUR",
    identifiers: {},
  };
  const diagnostics: Diagnostic[] = [
    { security: missing, reason: "MISSING_CONVERSION" },
    { security: shortPosition, reason: "UNSUPPORTED_NEGATIVE_POSITION" },
  ];
  const valuation = f.valuation(diagnostics);

  const result = calculateLookThrough(valuation, f.owned, f.resolutions, f.compositions);

  amount("6000", result.value("COMPANY"));
  assert(result.denominator() == null);
  assertStrictEquals(result.valuation, valuation);
  assertEquals(result.valuation.diagnostics, diagnostics);
  assertFalse(result.valuation.isEntireSelectionSupported());
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testEmptySelectionDoesNotInventPercentages", () => {
  const result = new Fixture().calculate();
  amount("0", result.total());
  assert(result.denominator() == null);
  assert(result.contributions.length === 0);
  reconciles(result);
});

Deno.test("LookThroughEngineTest.testUnverifiedWeightsExpandIntoClassifiedIssuers", async () => {
  const f = new Fixture();
  const fund = await f.instrument("unverified-fund", "FUND", null);
  const issuer = await f.instrument("issuer", "EQUITY", "SYNTH-CO");
  f.holding(fund, 10000);
  f.unverifiedComposition(fund, f.row(issuer, "0.6"), f.row(issuer, "0.4"));

  const result = f.calculate();

  reconciles(result);
  assertEquals(result.companies.length, 1);
  amount("10000", result.value("COMPANY"));
  amount("0", result.value("UNRESOLVED"));
  assert(result.value("UNVERIFIED_HOLDING").isZero());
  assert(result.contributions.every((row) => row.category === "COMPANY" && !isDirect(row)));
});

Deno.test("LookThroughEngineTest.testUnverifiedShortfallStaysUnresolvedAndIsNeverNormalized", async () => {
  const f = new Fixture();
  const fund = await f.instrument("unverified-short", "FUND", null);
  const issuer = await f.instrument("issuer", "EQUITY", "SYNTH-CO");
  f.holding(fund, 10000);
  f.unverifiedComposition(fund, f.row(issuer, "0.75"));

  const result = f.calculate();

  reconciles(result);
  amount("7500", result.value("COMPANY"));
  amount("2500", result.value("UNRESOLVED"));
  assertEquals(result.contributions.at(-1)!.reason, "NAV_SHORTFALL");
});

Deno.test("LookThroughEngineTest.testArithmeticallyInvalidUnverifiedSourceStaysEntirelyUnresolved", async () => {
  const f = new Fixture();
  const fund = await f.instrument("unverified-overfull", "FUND", null);
  const issuer = await f.instrument("issuer", "EQUITY", "SYNTH-CO");
  f.holding(fund, 10000);
  f.unverifiedComposition(fund, f.row(issuer, "0.9"), f.row(issuer, "0.2"));

  const result = f.calculate();

  reconciles(result);
  amount("0", result.value("COMPANY"));
  amount("10000", result.value("UNRESOLVED"));
  assertEquals(result.contributions[0].reason, "UNUSABLE_COMPOSITION");
});

Deno.test("LookThroughEngineTest.testRoundingExcessCompositionReconcilesExactly", async () => {
  const f = new Fixture();
  const fund = await f.instrument("rounding-fund", "FUND", null);
  const first = await f.instrument("first", "EQUITY", "CO-FIRST");
  const second = await f.instrument("second", "EQUITY", "CO-SECOND");
  f.holding(fund, 10000);
  // Published weights of a real fund can sum to just above 100 percent.
  f.unverifiedComposition(fund, f.row(first, "0.6"), f.row(second, "0.4000000001"));

  const result = f.calculate();

  reconciles(result);
  amount("10000", result.value("COMPANY"));
  amount("0", result.value("UNRESOLVED"));
});

Deno.test("LookThroughEngineTest.testBroadFundWithIdentifierlessRowsReconcilesAtRealisticSize", async () => {
  const f = new Fixture();
  const fund = await f.instrument("broad-fund", "FUND", null);
  f.holding(fund, 1_000_000);
  const rows: Constituent[] = [];
  // 1250 identified equities plus 16 cash-like rows without identifiers,
  // the shape of a broad global fund. Weights are exact decimals.
  for (let index = 0; index < 1250; index++) {
    rows.push(f.row(await f.instrument("equity-" + index, "EQUITY", "CO-" + index), "0.00079936"));
  }
  for (let index = 0; index < 16; index++) {
    rows.push({ instrument: { label: "Synthetic cash " + index, identifiers: {} }, weight: "0.00005" });
  }
  f.composition(fund, ...rows);

  const result = f.calculate();

  reconciles(result);
  assertEquals(result.contributions.length, 1266);
  assertEquals(result.companies.length, 1250);
  amount("999200", result.value("COMPANY"));
  // Missing identifiers stay unresolved: they are not invented as cash.
  amount("800", result.value("UNRESOLVED"));
  amount("0", result.value("CASH_OR_OTHER"));
  assertEquals(
    result.contributions.filter((contribution) =>
      contribution.reason === "MISSING_RESOLUTION" && contribution.resolution == null
    ).length,
    16,
  );
});

Deno.test("LookThroughEngineTest.testNegativeRowsWithoutIdentifierAreNettedIntoUnresolvedRemainder", async () => {
  const f = new Fixture();
  const fund = await f.instrument("netted-fund", "FUND", null);
  const first = await f.instrument("first-share", "EQUITY", "CO-1");
  const second = await f.instrument("second-share", "EQUITY", "CO-2");
  const cash: CompositionInstrument = { label: "Synthetic cash", identifiers: {} };
  const forward: CompositionInstrument = { label: "Synthetic forward", identifiers: {} };
  for (const unidentified of [cash, forward]) {
    f.resolutions.set(
      instrumentKey(unidentified),
      await resolve(unidentified, [], () => Promise.resolve([]), () => false),
    );
  }
  f.holding(fund, 1_000_000);
  const source = f.composition(
    fund,
    f.row(first, "0.6"),
    f.row(cash, "0.0005"),
    f.row(second, "0.39965"),
    f.row(forward, "-0.00015"),
  );

  const result = f.calculate();

  reconciles(result);
  amount("1000000", result.total());
  assertEquals(result.companies.length, 2);
  amount("600000", companyTotal(result.companies[0]));
  amount("399650", companyTotal(result.companies[1]));
  amount("999650", result.value("COMPANY"));
  amount("350", result.value("UNRESOLVED"));
  amount("0", result.value("CASH_OR_OTHER"));
  assertEquals(result.contributions.length, 3);
  const netted = result.contributions[1];
  assertEquals(netted.category, "UNRESOLVED");
  assertStrictEquals(netted.instrument, cash);
  amount("350", netted.value);
  assertEquals(netted.path[0].sourceIndex, 1);
  assert(
    netted.path[0].composition.diagnostics.some((d) =>
      d.reason === "NETTED_IDENTIFIERLESS_ROWS" && d.sourceIndex == null
    ),
  );
  assertEquals(source.constituents.length, 4);
});

// Plain-named tests for the branches the Java tests do not reach.

Deno.test("look-through result: a company needs its identity as first listing, and labels follow the listings", async () => {
  const f = new Fixture();
  const share = await f.instrument("share", "EQUITY", "issuer");
  const fund = await f.instrument("fund", "FUND", null);
  f.holding(fund, 1000);
  f.composition(fund, f.row(share, "1"));
  const result = f.calculate();
  const issuer = result.companies[0];
  assertEquals(companyLabel(issuer), "Synthetic share");
  assertEquals(listingLabel(issuer, company("elsewhere")), "elsewhere");
  assertEquals(result.companyOf(result.contributions[0]), company("issuer"));
  let thrown: unknown = null;
  try {
    makeCompany(company("a"), new Dec(0), new Dec(0), [], [company("b")]);
  } catch (e) {
    thrown = e;
  }
  assert(thrown instanceof RangeError);
});

Deno.test("look-through result: contributions that do not reconcile with the valuation are refused", async () => {
  const f = new Fixture();
  const share = await f.instrument("share", "EQUITY", "issuer");
  f.holding(share, 1000);
  const result = f.calculate();
  let thrown: unknown = null;
  try {
    new LookThroughResult(f.valuation([]), result.contributions.slice(0, 0));
  } catch (e) {
    thrown = e;
  }
  assert(thrown instanceof RangeError);
});

Deno.test("look-through engine: unresolved and derivative inputs", async () => {
  const f = new Fixture();
  const unresolvedKind = await f.instrument("opaque", null, null);
  const fund = await f.instrument("derivative-fund", "FUND", null);
  f.holding(unresolvedKind, 100);
  f.holding(fund, 100);
  f.unverifiedCompositions.set(identifierKey(identity("derivative-fund")), {
    provenance: {
      source: SOURCE,
      fund,
      retrievedAt: RETRIEVED,
      providerRefreshedAt: null,
      holdingsEffectiveDate: null,
    },
    denominator: "UNKNOWN",
    exposureBasis: "DERIVATIVE_EXPOSURE",
    completeness: "UNKNOWN",
    constituents: [],
  });
  const result = f.calculate();
  assertEquals(result.contributions.map((c) => c.reason), ["UNRESOLVED_INSTRUMENT", "UNUSABLE_COMPOSITION"]);
  reconciles(result);
});

Deno.test("look-through engine: an unverified source of another instrument is a mismatch", async () => {
  const f = new Fixture();
  const fund = await f.instrument("fund", "FUND", null);
  const other = await f.instrument("other", "FUND", null);
  const share = await f.instrument("share", "EQUITY", "issuer");
  f.holding(fund, 100);
  f.unverifiedComposition(other, f.row(share, "1"));
  f.unverifiedCompositions.set(
    identifierKey(identity("fund")),
    f.unverifiedCompositions.get(identifierKey(identity("other")))!,
  );
  const result = f.calculate();
  assertEquals(result.contributions[0].reason, "COMPOSITION_IDENTITY_MISMATCH");
  const asCategory: Category = result.contributions[0].category;
  assertEquals(asCategory, "UNRESOLVED");
});
