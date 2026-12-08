// Port of LookThroughAnalysisTest: the analysis from a valuation, retained provider evidence and held classifications.
import { assert, assertEquals, assertFalse } from "@std/assert";
import type { Completeness, Denominator, ExposureBasis, FundComposition } from "../../src/core/composition.ts";
import { providerAccount } from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import type { Snapshot } from "../../src/core/composition_refresh_coordinator.ts";
import type { HeldInstrument } from "../../src/core/held_instrument.ts";
import { asCompositionInstrument } from "../../src/core/held_instrument.ts";
import {
  identifier,
  instrumentEvidence,
  type InstrumentResolution,
  provenance as provenanceOf,
} from "../../src/core/instrument_evidence.ts";
import type { AssetType } from "../../src/core/instrument_kind.ts";
import { resolve } from "../../src/core/instrument_resolver.ts";
import { IoError } from "../../src/http/io_error.ts";
import { money } from "../../src/core/money.ts";
import type { SecuritiesValuation } from "../../src/core/securities_valuation.ts";
import { calculate, diagnostics } from "../../src/job/look_through_analysis.ts";
import { lookupText } from "../../src/page/look_through_view_presenter.ts";
import * as Texts from "../../src/page/texts.ts";
import { assertDec } from "../support/decimal.ts";
import { SyntheticHoldings } from "../support/synthetic_holdings.ts";

const ACCOUNT = providerAccount("synthetic", "test");
const NOW = "2026-01-31T12:00:00Z";
const DATE = "2026-01-31";

class Fixture {
  readonly holdings = new SyntheticHoldings();

  holding(id: string, shares: number): HeldInstrument {
    return this.holdings.hold(`Synthetic ${id}`, id, shares, 10);
  }

  valuation(...selected: HeldInstrument[]): SecuritiesValuation {
    return this.holdings.valuation(DATE, selected);
  }
}

async function resolution(instrument: CompositionInstrument, type: AssetType): Promise<InstrumentResolution> {
  const provenance = provenanceOf(ACCOUNT, "synthetic-evidence", NOW);
  const evidence = instrumentEvidence(
    instrument.identifiers,
    { value: identifier("synthetic", instrument.identifiers["ISIN"]), provenance },
    { value: type, provenance },
    type === "EQUITY" ? { value: identifier("synthetic-company", "company"), provenance } : null,
  );
  return await resolve(instrument, [evidence], () => Promise.resolve([]), () => false);
}

const composition = (
  parent: CompositionInstrument,
  denominator: Denominator,
  basis: ExposureBasis,
  completeness: Completeness,
  child: CompositionInstrument,
  weight: string,
): FundComposition => ({
  provenance: {
    source: ACCOUNT,
    fund: parent,
    retrievedAt: NOW,
    providerRefreshedAt: null,
    holdingsEffectiveDate: null,
  },
  denominator,
  exposureBasis: basis,
  completeness,
  constituents: [{ instrument: child, weight }],
});

const snapshot = (
  usable: FundComposition | null,
  unverified: FundComposition | null,
  resolutions: readonly InstrumentResolution[],
  latestAttempt: Snapshot["latestAttempt"] = null,
): Snapshot => ({
  attemptedAt: NOW,
  latestAttempt,
  usableComposition: usable,
  unverifiedComposition: unverified,
  resolutions,
});

Deno.test("LookThroughAnalysisTest.testCurrentSelectionProducesResultBeforeAnyProviderResponse", () => {
  const f = new Fixture();
  const selected = f.holding("SYNTHETIC-ONE", 6);
  f.holding("SYNTHETIC-UNSELECTED", 20);
  const result = calculate(f.valuation(selected), [], []);
  assertEquals(result.denominator(), money("EUR", 6000));
  assertDec(result.value("UNRESOLVED"), "6000");
  assertEquals(result.contributions.length, 1);
  assert(result.companies.length === 0);
});

Deno.test("LookThroughAnalysisTest.testRetainedEvidenceCombinesDirectAndIndirectExposureWithoutNormalizing", async () => {
  const f = new Fixture();
  const share = f.holding("SYNTHETIC-SHARE", 6);
  const fund = f.holding("SYNTHETIC-FUND", 4);
  const child = asCompositionInstrument(share);
  const parent = asCompositionInstrument(fund);
  const fundComposition = composition(parent, "TOTAL_FUND_NAV", "PHYSICAL_HOLDINGS", "PARTIAL", child, "0.5");
  const retained = snapshot(fundComposition, null, [await resolution(child, "EQUITY")]);
  const result = calculate(f.valuation(share, fund), [retained], []);
  assertEquals(result.denominator(), money("EUR", 10000));
  const company = result.companies[0];
  assertDec(company.direct, "6000");
  assertDec(company.indirect, "2000");
  assertDec(result.value("UNRESOLVED"), "2000");
  assertDec(result.total(), "10000");
});

Deno.test("LookThroughAnalysisTest.testUnverifiedCompositionExpandsIntoClassifiedConstituents", async () => {
  const f = new Fixture();
  const fund = f.holding("SYNTHETIC-FUND", 4);
  const parent = asCompositionInstrument(fund);
  const child: CompositionInstrument = { label: "Synthetic position", identifiers: { ISIN: "SYNTHETIC-CHILD" } };
  const unverified = composition(parent, "UNKNOWN", "UNKNOWN", "UNKNOWN", child, "1");
  const retained = snapshot(null, unverified, [await resolution(child, "EQUITY")]);
  const result = calculate(f.valuation(fund), [retained], []);
  assertDec(result.value("UNVERIFIED_HOLDING"), "0");
  assertDec(result.value("UNRESOLVED"), "0");
  assertEquals(result.companies.length, 1);
  assertDec(result.companies[0].indirect, "4000");
});

Deno.test("LookThroughAnalysisTest.testChangedPricesRecalculateWithoutStoredDerivedResults", () => {
  const f = new Fixture();
  const security = f.holding("SYNTHETIC-SHARE", 6);
  const first = calculate(f.valuation(security), [], []);
  f.holdings.setPrice(security, 20);
  const second = calculate(f.valuation(security), [], []);
  assertEquals(first.denominator(), money("EUR", 6000));
  assertEquals(second.denominator(), money("EUR", 12000));
});

Deno.test("LookThroughAnalysisTest.testInvalidCompositionIsNotReportedAsMissingClassification", () => {
  const f = new Fixture();
  const fund = f.holding("SYNTHETIC-FUND", 4);
  const parent = asCompositionInstrument(fund);
  const invalid = composition(parent, "UNKNOWN", "UNKNOWN", "UNKNOWN", parent, "-0.1");
  const retained = snapshot(null, null, [], { status: "RECEIVED", composition: invalid, retryAfter: null });
  const result = calculate(f.valuation(fund), [retained], []);
  assertEquals(result.contributions[0].reason, "UNUSABLE_COMPOSITION");
  assertDec(result.value("UNRESOLVED"), "4000");
});

Deno.test("LookThroughAnalysisTest.testIdentifierlessPositionIsNotInventedAsCash", () => {
  const f = new Fixture();
  const fund = f.holding("SYNTHETIC-FUND", 4);
  const parent = asCompositionInstrument(fund);
  const child: CompositionInstrument = { label: "Synthetic unknown asset", identifiers: {} };
  const unverified = composition(parent, "UNKNOWN", "UNKNOWN", "UNKNOWN", child, "1");
  const retained = snapshot(null, unverified, []);
  const result = calculate(f.valuation(fund), [retained], []);
  assertDec(result.value("UNRESOLVED"), "4000");
  assert(result.value("CASH_OR_OTHER").isZero());
});

function unverifiedFund(fund: HeldInstrument, child: CompositionInstrument, lookup: InstrumentResolution): Snapshot {
  const unverified = composition(asCompositionInstrument(fund), "UNKNOWN", "UNKNOWN", "UNKNOWN", child, "1");
  return snapshot(null, unverified, [lookup]);
}

Deno.test("LookThroughAnalysisTest.testAnsweredEmptyLookupOfListedShareIsAssumedCompany", async () => {
  const f = new Fixture();
  const fund = f.holding("SYNTHETIC-FUND", 4);
  const child: CompositionInstrument = { label: "Synthetic Holding Corp", identifiers: { ISIN: "ZZ0000000019" } };
  const lookup = await resolve(child, [], () => Promise.resolve([]), () => true);
  assertEquals(lookup.reason, "ASSUMED_COMPANY");
  const result = calculate(f.valuation(fund), [unverifiedFund(fund, child, lookup)], []);
  assertEquals(result.companies.length, 1);
  assert(result.value("UNRESOLVED").isZero());
  assert(diagnostics(result).includes("assumed=1"));
});

Deno.test("LookThroughAnalysisTest.testFailedLookupStaysUnresolvedAndKeepsItsStatus", async () => {
  const f = new Fixture();
  const fund = f.holding("SYNTHETIC-FUND", 4);
  const child: CompositionInstrument = { label: "Synthetic Holding Corp", identifiers: { ISIN: "ZZ0000000019" } };
  const lookup = await resolve(child, [], () => Promise.reject(new IoError("failed")), () => true);
  const result = calculate(f.valuation(fund), [unverifiedFund(fund, child, lookup)], []);
  assert(result.companies.length === 0);
  const resolutionOfRow = result.contributions[0].resolution!;
  assertEquals(resolutionOfRow.lookupStatus, "FAILED");
  const line = diagnostics(result);
  assert(line.includes("resolved=0, assumed=0"), line);
  assert(line.includes("{MISSING_IDENTITY=1}"), line);
  assert(line.includes("{FAILED=1}"), line);
  assertFalse(line.includes("ZZ00") || line.includes("Synthetic"), line);
  assertEquals(
    lookupText(resolutionOfRow, Texts.LookThroughReasonMissingIdentity),
    Texts.LookThroughReasonLookupFailed,
  );
});

Deno.test("LookThroughAnalysisTest.testReasonTextsDistinguishLookupOutcomes", async () => {
  const company: CompositionInstrument = { label: "Synthetic Holding Corp", identifiers: { ISIN: "ZZ0000000019" } };
  const fundLike: CompositionInstrument = {
    label: "Synthetic Money Market Fund",
    identifiers: { ISIN: "ZZ0000000029" },
  };
  const missing = Texts.LookThroughReasonMissingIdentity;
  const none = () => Promise.resolve([]);
  assertEquals(
    lookupText(await resolve(company, [], none, () => false), missing),
    Texts.LookThroughReasonLookupPending,
  );
  assertEquals(
    lookupText(await resolve(fundLike, [], none, () => true), missing),
    Texts.LookThroughReasonNameNotCompany,
  );
  assertEquals(
    lookupText(
      await resolve({ label: "Synthetic Ticker Only", identifiers: { symbol: "SYN" } }, [], none, () => true),
      missing,
    ),
    Texts.LookThroughReasonNoClassificationFound,
  );
});

Deno.test("a snapshot without a composition adds nothing and diagnostics count a resolved constituent", async () => {
  const f = new Fixture();
  const fund = f.holding("SYNTHETIC-FUND", 4);
  const parent = asCompositionInstrument(fund);
  const child: CompositionInstrument = { label: "Synthetic position", identifiers: { ISIN: "SYNTHETIC-CHILD" } };
  const unverified = composition(parent, "UNKNOWN", "UNKNOWN", "UNKNOWN", child, "1");
  const retained = [snapshot(null, null, []), snapshot(null, unverified, [await resolution(child, "EQUITY")])];
  const line = diagnostics(calculate(f.valuation(fund), retained, []));
  assert(line.includes("resolved=1, assumed=0"), line);
  assert(line.includes("{NOT_NEEDED=1}"), line);
});

Deno.test("the lookup that went furthest is the one that the analysis keeps", async () => {
  const f = new Fixture();
  const fund = f.holding("SYNTHETIC-FUND", 4);
  const child: CompositionInstrument = { label: "Synthetic Holding Corp", identifiers: { ISIN: "ZZ0000000019" } };
  const outcomes = [
    await resolve(child, [], () => Promise.resolve([]), () => false),
    await resolve(child, [], () => Promise.reject(new IoError("failed")), () => true),
    await resolve(child, [], () => Promise.resolve([]), () => true),
    await resolve(child, [], () => Promise.reject(new IoError("failed")), () => true),
  ];
  assertEquals(outcomes.map((o) => o.lookupStatus), ["BUDGET_EXHAUSTED", "FAILED", "ATTEMPTED", "FAILED"]);
  assertEquals(outcomes[2].reason, "ASSUMED_COMPANY");
  const retained = outcomes.map((outcome) => unverifiedFund(fund, child, outcome));
  const result = calculate(f.valuation(fund), retained, []);
  assertEquals(result.contributions[0].resolution!.reason, "ASSUMED_COMPANY");
  // an attempted lookup beats a failed one, and a failed one beats a lookup that was not made
  const other: CompositionInstrument = { label: "Synthetic Money Market Fund", identifiers: { ISIN: "ZZ0000000029" } };
  const attempted = await resolve(other, [], () => Promise.resolve([]), () => true);
  assertEquals(attempted.lookupStatus, "ATTEMPTED");
  const failed = await resolve(other, [], () => Promise.reject(new IoError("failed")), () => true);
  const second = calculate(f.valuation(fund), [
    unverifiedFund(fund, other, failed),
    unverifiedFund(fund, other, attempted),
    unverifiedFund(fund, other, failed),
  ], []);
  assertEquals(second.contributions[0].resolution!.lookupStatus, "ATTEMPTED");
});
