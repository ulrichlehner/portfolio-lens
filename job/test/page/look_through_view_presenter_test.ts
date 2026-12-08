// Port of LookThroughViewPresenterTest: synthetic-only tests of the presenter. The look-through result is built through
// the public pipeline (valuation adapter plus engine). The Java maps keyed by records are keyed by `identifierKey`,
// `instrumentKey` and `identifiersKey`; Optional values are null; `BigDecimal.compareTo` is `assertDec`.
import { assert, assertEquals, assertFalse, assertNotEquals, assertStringIncludes } from "@std/assert";
import type { CompanyAttributes } from "../../src/core/company_attributes.ts";
import { emptySnapshot, type Snapshot } from "../../src/core/company_enrichment_service.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { Dec } from "../../src/core/decimal.ts";
import { FundOverlap, sharedCount } from "../../src/core/fund_overlap.ts";
import { type Identifier, identifier } from "../../src/core/instrument_evidence.ts";
import { resolve } from "../../src/core/instrument_resolver.ts";
import {
  type Category,
  identifierKey,
  instrumentKey,
  type LookThroughResult,
} from "../../src/core/look_through_result.ts";
import { money } from "../../src/core/money.ts";
import { type Entry, type RevenueSplit, revenueSplitOf } from "../../src/core/revenue_split.ts";
import { identifiersKey } from "../../src/core/session_composition_store.ts";
import type { Grouping } from "../../src/page/look_through_grouping.ts";
import { LookThroughOverlapModel } from "../../src/page/look_through_overlap_model.ts";
import {
  type CategoryRow,
  chart as chartOf,
  type CompanyRow,
  contentState,
  type ContributionRow,
  directFraction,
  type ExcludedRow,
  type GroupKind,
  type GroupRow,
  isChartEmpty,
  isGrouped,
  legend,
  LookThroughViewPresenter,
  type Model,
  type Row,
  type RowKey,
  rowKeyOf,
  rowKeyText,
  type Segment,
  type SegmentKind,
  top,
  TOP_COMPANIES,
  widths,
} from "../../src/page/look_through_view_presenter.ts";
import { format } from "../../src/page/message_format.ts";
import * as Texts from "../../src/page/texts.ts";
import { Values } from "../../src/page/values.ts";
import { assertDec } from "../support/decimal.ts";
import { PageFixture } from "../support/page_fixture.ts";

const RETRIEVED = "2026-01-16T12:00:00Z";
const VALUATION_DATE = "2026-01-15";

const model = (result: LookThroughResult): Model => new LookThroughViewPresenter().present(result);
const companies = (m: Model): CompanyRow[] => m.rows.filter((r): r is CompanyRow => r.kind === "COMPANY");
const company = (m: Model, label: string): CompanyRow => companies(m).find((r) => r.label === label)!;
const category = (m: Model, c: Category): CategoryRow =>
  m.rows.filter((r): r is CategoryRow => r.kind === "CATEGORY").find((r) => r.category === c)!;
const excluded = (m: Model, label: string): ExcludedRow =>
  m.rows.filter((r): r is ExcludedRow => r.kind === "EXCLUDED").find((r) => r.label === label)!;
const sum = (values: Iterable<Dec>): Dec => [...values].reduce((a, b) => a.plus(b), new Dec(0));

function allocatedShares(m: Model): Dec {
  let total = new Dec(0);
  for (const row of m.rows) {
    if (row.kind === "COMPANY") total = total.plus(row.share!);
    else if (row.kind === "CATEGORY") total = total.plus(row.share!);
  }
  return total;
}

function keys(rows: readonly Row[]): RowKey[] {
  const out: RowKey[] = [];
  for (const row of rows) {
    out.push(row.key);
    if (row.kind === "GROUP") out.push(...keys(row.companies));
    else if (row.kind === "COMPANY") out.push(...keys(row.contributions));
    else if (row.kind === "CATEGORY") out.push(...keys(row.details));
  }
  return out;
}

const keyTexts = (rows: readonly Row[]) => keys(rows).map(rowKeyText);
const missing = (): CompositionInstrument => ({
  label: "Synthetic missing constituent",
  identifiers: { "synthetic:instrument": "missing" },
});
const isinKey = (isin: string) => identifiersKey({ ISIN: isin });

Deno.test("LookThroughViewPresenterTest.testCalculatingStateUntilTheFirstResult", () => {
  assertEquals(contentState(false, true), "CALCULATING");
  assertEquals(contentState(true, true), "CALCULATED");
  assertEquals(contentState(true, false), "CALCULATED");
  assertEquals(contentState(false, false), "NONE");
});

Deno.test("LookThroughViewPresenterTest.testMergedCompanyNamesItsOtherListings", async () => {
  // spec "Two share classes": class A 600 through one fund, class C 400 through another (change merge-share-classes)
  const f = new PageFixture();
  const classA = await f.instrument("class-a", "EQUITY", "SYNTH-A", "Synthetic Holdings Class A");
  const classC = await f.instrument("class-c", "EQUITY", "SYNTH-C", "Synthetic Holdings Class C");
  const first = await f.instrument("first-fund", "FUND", null);
  const second = await f.instrument("second-fund", "FUND", null);
  await f.hold("first-fund", "Synthetic first fund", "FUND", null, 1, 600);
  await f.hold("second-fund", "Synthetic second fund", "FUND", null, 1, 400);
  f.composition(first, [f.row(classA, "1")]);
  f.composition(second, [f.row(classC, "1")]);
  const lei = "SYNTHETIC0000000000LEI";
  const merged = f.result().merged(
    new Map([
      [identifierKey(identifier("synthetic:company", "SYNTH-A")), lei],
      [identifierKey(identifier("synthetic:company", "SYNTH-C")), lei],
    ]),
  );

  const row = company(model(merged), "Synthetic Holdings Class A");
  const separate = model(f.result());
  assertDec(
    row.total,
    company(separate, "Synthetic Holdings Class A").total.plus(company(separate, "Synthetic Holdings Class C").total)
      .toString(),
  );
  assertEquals(row.contributions.length, 2);
  assertEquals(
    row.detail,
    "Includes Synthetic Holdings Class C (SYNTH-C), linked to the same company by the GLEIF register",
  );
  assert(companies(model(merged)).every((r) => r.label !== "Synthetic Holdings Class C"));
  // the funds overlap in the merged company
  assertEquals(sharedCount(FundOverlap.of(merged).pair(0, 1)), 1);
  assertEquals(sharedCount(FundOverlap.of(f.result()).pair(0, 1)), 0);
});

Deno.test("LookThroughViewPresenterTest.testDirectlyClassifiedSecuritiesExcludeFundsAndUnknownSecurities", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic direct company holding", "EQUITY", "SYNTH-CO", 3, 10);
  await f.hold("fund", "Synthetic fund holding", "FUND", null, 1, 100);
  await f.hold("unknown", "Synthetic unknown holding", null, null, 1, 10);

  const m = model(f.result());

  assertEquals(m.directlyClassified, new Set([isinKey("SYNTH-company")]));
});

Deno.test("LookThroughViewPresenterTest.testDirectAndTwoFundOverlapAggregatesIntoOneCompanyWithTraceableSources", async () => {
  const f = new PageFixture();
  const direct = await f.hold("company", "Synthetic direct company holding", "EQUITY", "SYNTH-CO", 3, 10);
  await f.hold("first-fund", "Synthetic first fund holding", "FUND", null, 1, 100);
  await f.hold("second-fund", "Synthetic second fund holding", "FUND", null, 1, 100);
  f.holdings.deposit(9000);

  const co = await f.instrument("company", "EQUITY", "SYNTH-CO");
  const cash = await f.instrument("cash", "CASH", null);
  const ungrouped = await f.instrument("ungrouped", "EQUITY", null);
  const nested = await f.instrument("nested-fund", "FUND", null);

  f.composition(f.instruments.get("first-fund")!, [
    f.row(co, "0.4"),
    f.row(cash, "0.1"),
    f.row(ungrouped, "0.2"),
    f.row(missing(), "0.3"),
  ]);
  f.composition(f.instruments.get("second-fund")!, [f.row(co, "0.5"), f.row(nested, "0.5")]);

  const result = f.result();
  const m = model(result);

  const companyRow = company(m, "Synthetic company");
  assertDec(companyRow.direct, "3000");
  assertDec(companyRow.indirect, "9000");
  assertDec(companyRow.total, "12000");
  assertEquals(companyRow.contributions.length, 3);

  const directRows = companyRow.contributions.filter((c) => c.direct);
  assertEquals(directRows.length, 1);
  assertEquals(directRows[0].origin, direct.name);
  assertEquals(directRows[0].path, "");
  assertEquals(directRows[0].sourceText, Texts.LookThroughSourceDirect);
  assertDec(directRows[0].value, "3000");

  const indirectRows = companyRow.contributions.filter((c) => !c.direct);
  assertEquals(indirectRows.length, 2);
  assertEquals(indirectRows.filter((c) => c.path === "Synthetic first-fund").length, 1);
  assertEquals(indirectRows.filter((c) => c.path === "Synthetic second-fund").length, 1);
  assertEquals(indirectRows.filter((c) => c.origin.endsWith("fund holding")).length, 2);

  assertDec(category(m, "CASH_OR_OTHER").value, "1000");
  assertDec(category(m, "UNGROUPED_EQUITY").value, "2000");
  assertDec(category(m, "UNRESOLVED").value, "8000");

  assertEquals(m.denominator, money("EUR", 23000));
  assert(m.denominatorText != null);
  assertEquals(m.completeness, "PARTIAL");

  const allocated = companyRow.total.plus(category(m, "UNGROUPED_EQUITY").value)
    .plus(category(m, "CASH_OR_OTHER").value).plus(category(m, "UNRESOLVED").value);
  assertDec(allocated, result.total().toString());
  assertDec(result.total(), String(result.valuation.valuedSubset.amount));
  assertDec(result.value("COMPANY"), "12000");

  assert(Math.abs(allocatedShares(m).toNumber() - 1) < 0.0001);
});

Deno.test("LookThroughViewPresenterTest.testSingleDirectCompanyIsCompleteWhileZeroCategoriesStayVisible", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic direct company holding", "EQUITY", "SYNTH-ONE", 1, 10);

  const m = model(f.result());

  assertEquals(m.completeness, "COMPLETE");
  assertEquals(m.denominator, money("EUR", 1000));
  assertEquals(m.rows.filter((r) => r.kind === "CATEGORY").length, 3);
  assertDec(category(m, "UNGROUPED_EQUITY").value, 0);
  assertDec(category(m, "CASH_OR_OTHER").value, 0);
  assertDec(category(m, "UNRESOLVED").value, 0);

  const companyRow = company(m, "Synthetic company");
  assertDec(companyRow.total, "1000");
  assertDec(companyRow.share, "1");
});

Deno.test("LookThroughViewPresenterTest.testIncompleteValuationWithholdsEveryShareAndStaysPartial", async () => {
  const f = new PageFixture();
  await f.holdWithoutPrice("unpriced-company", "Synthetic unpriced holding", "EQUITY", "SYNTH-UNPRICED", 4);
  await f.hold("priced-company", "Synthetic priced holding", "EQUITY", "SYNTH-PRICED", 1, 100);

  const m = model(f.result());

  assertEquals(m.denominator, null);
  assertEquals(m.denominatorText, null);
  assertEquals(m.completeness, "PARTIAL");

  for (const row of m.rows) {
    if (row.kind === "COMPANY") {
      assertEquals(row.share, null);
      assertEquals(row.shareText, null);
      row.contributions.forEach((c) => assertEquals(c.shareText, null));
    } else if (row.kind === "CATEGORY") {
      assertEquals(row.share, null);
      assertEquals(row.shareText, null);
    }
  }

  assertEquals(excluded(m, "Synthetic unpriced holding").exclusion, "MISSING_VALUATION");
  assertDec(company(m, "Synthetic priced-company").total, "10000");
});

Deno.test("LookThroughViewPresenterTest.testExcludedNegativePositionStaysVisibleAndPreventsCompleteStatus", async () => {
  const f = new PageFixture();
  await f.hold("positive", "Synthetic positive holding", "EQUITY", "SYNTH-POS", 2, 50);
  const negative = f.holdings.hold("Synthetic negative holding", "SYNTH-NEG", -3, 30);
  f.selected.push(negative);

  const m = model(f.result());

  assertEquals(m.denominator, money("EUR", 10000));
  assertEquals(m.completeness, "PARTIAL");
  assertEquals(excluded(m, "Synthetic negative holding").exclusion, "UNSUPPORTED_NEGATIVE_POSITION");

  const companyRow = company(m, "Synthetic positive");
  assertDec(companyRow.total, "10000");
  assertDec(companyRow.share, "1");
  assertDec(category(m, "UNRESOLVED").value, 0);
});

Deno.test("LookThroughViewPresenterTest.testRoundedResidualKeepsResultPartialAlthoughSharesReachOne", async () => {
  const f = new PageFixture();
  await f.hold("rounding-fund", "Synthetic rounding fund holding", "FUND", null, 1, 100);

  const co = await f.instrument("rounding-company", "EQUITY", "SYNTH-ROUND");
  f.composition(f.instruments.get("rounding-fund")!, [f.row(co, "0.999999")]);

  const m = model(f.result());

  const companyRow = company(m, "Synthetic rounding-company");
  assertDec(companyRow.total, "9999.99");
  assertDec(category(m, "UNRESOLVED").value, "0.01");
  assertEquals(m.completeness, "PARTIAL");
  assert(m.denominator != null);

  assertDec(companyRow.share, "0.999999");
  assertDec(category(m, "UNRESOLVED").share, "0.000001");
  assertDec(allocatedShares(m), "1");
});

Deno.test("LookThroughViewPresenterTest.testUnverifiedCompositionCompletenessStaysPartialDespiteExactAllocation", async () => {
  const f = new PageFixture();
  await f.hold("unverified-fund", "Synthetic unverified fund holding", "FUND", null, 1, 100);
  f.composition(f.instruments.get("unverified-fund")!, [
    f.row(await f.instrument("all-in-company", "EQUITY", "SYNTH-ALL-IN"), "1"),
  ], "UNKNOWN");

  const result = f.result();
  const m = model(result);

  assertDec(category(m, "UNRESOLVED").value, "0");
  assertDec(category(m, "UNGROUPED_EQUITY").value, "0");
  assertDec(category(m, "CASH_OR_OTHER").value, "0");
  assertDec(company(m, "Synthetic all-in-company").total, "10000");
  assert(m.denominator != null);
  assertDec(result.total(), String(result.valuation.valuedSubset.amount));
  assertEquals(m.completeness, "PARTIAL");
});

Deno.test("LookThroughViewPresenterTest.testAffirmativelyCompleteCompositionCanReachCompleteCoverage", async () => {
  const f = new PageFixture();
  await f.hold("verified-fund", "Synthetic verified fund holding", "FUND", null, 1, 100);
  f.composition(f.instruments.get("verified-fund")!, [
    f.row(await f.instrument("verified-company", "EQUITY", "SYNTH-VERIFIED"), "1"),
  ], "COMPLETE");

  const m = model(f.result());

  assertDec(category(m, "UNRESOLVED").value, "0");
  assertDec(company(m, "Synthetic verified-company").total, "10000");
  assertEquals(m.completeness, "COMPLETE");
});

Deno.test("LookThroughViewPresenterTest.testValuedFundWithZeroResidualStaysCountedWithoutZeroRows", async () => {
  const f = new PageFixture();
  await f.hold("fund", "Synthetic valued fund holding", "FUND", null, 100, 10);
  const co = await f.instrument("company", "EQUITY", "SYNTH-CO");
  // The residual is 0.000001 of 100000 minor units: a tenth of a cent
  f.composition(f.instruments.get("fund")!, [f.row(co, "0.999999")]);

  const m = model(f.result());

  assertEquals(companies(m).length, 1);
  assertEquals(category(m, "UNRESOLVED").details.length, 0);
  assertEquals(m.summary.heldFunds, 1);
  assertEquals(m.summary.decomposedFunds, 1);
});

Deno.test("LookThroughViewPresenterTest.testCompaniesWorthLessThanTheMinorUnitAreNeitherListedNorRanked", async () => {
  const f = new PageFixture();
  await f.hold("big", "Synthetic big holding", "EQUITY", "SYNTH-BIG", 1, 10);
  await f.hold("tiny-fund", "Synthetic tiny fund holding", "FUND", null, 1, 0.01);
  const small = await f.instrument("small", "EQUITY", "SYNTH-SMALL");
  const other = await f.instrument("other", "EQUITY", "SYNTH-OTHER");
  f.composition(f.instruments.get("tiny-fund")!, [f.row(small, "0.4"), f.row(other, "0.6")]);

  const m = model(f.result());
  const labels = companies(m).map((r) => r.label);

  assertEquals(labels, ["Synthetic big", "Synthetic other"]);
  assertEquals(chartOf(m).companies.length, 2);
});

Deno.test("LookThroughViewPresenterTest.testCompaniesSortByTotalDescendingThenByIdentifier", async () => {
  const f = new PageFixture();
  await f.hold("company-b", "Synthetic B holding", "EQUITY", "SYNTH-B", 1, 10);
  await f.hold("company-a", "Synthetic A holding", "EQUITY", "SYNTH-A", 1, 10);
  await f.hold("company-c", "Synthetic C holding", "EQUITY", "SYNTH-C", 2, 10);

  const labels = companies(model(f.result())).map((r) => r.label);

  assertEquals(labels, ["Synthetic company-c", "Synthetic company-a", "Synthetic company-b"]);
});

Deno.test("LookThroughViewPresenterTest.testChartModelHasOnlyCompaniesWithDirectAndIndirectParts", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic direct company holding", "EQUITY", "SYNTH-CO", 3, 10);
  await f.hold("fund", "Synthetic fund holding", "FUND", null, 1, 100);
  await f.hold("unknown-fund", "Synthetic unknown fund holding", "FUND", null, 1, 100);

  const co = await f.instrument("company", "EQUITY", "SYNTH-CO");
  const cash = await f.instrument("cash", "CASH", null);
  const ungrouped = await f.instrument("ungrouped", "EQUITY", null);
  f.composition(f.instruments.get("fund")!, [f.row(co, "0.6"), f.row(cash, "0.1"), f.row(ungrouped, "0.3")]);

  const m = model(f.result());
  const chart = chartOf(m);

  assertEquals(chart.companies.length, 1);
  const entry = chart.companies[0];
  assertEquals(entry.key, company(m, "Synthetic company").key);
  assertEquals(entry.label, "Synthetic company");
  assertDec(entry.direct, "3000");
  assertDec(entry.indirect, "6000");
  assertDec(entry.total, "9000");
  assert(Math.abs(directFraction(entry) - 1 / 3) < 0.0001);
  assertEquals(entry.shareText, Values.Percent2.format(company(m, "Synthetic company").share!.toNumber()));

  // cash, ungrouped equities and the unresolved fund stay out
  assertDec(category(m, "CASH_OR_OTHER").value, "1000");
  assertDec(category(m, "UNGROUPED_EQUITY").value, "3000");
  assert(category(m, "UNRESOLVED").value.gt(0));
  assertEquals(top(chart), chart.companies);
});

Deno.test("LookThroughViewPresenterTest.testChartModelWithoutCompaniesIsEmpty", async () => {
  const f = new PageFixture();
  await f.hold("unknown-fund", "Synthetic unknown fund holding", "FUND", null, 1, 100);

  const chart = chartOf(model(f.result()));

  assert(isChartEmpty(chart));
  assertEquals(top(chart), []);
});

Deno.test("LookThroughViewPresenterTest.testChartModelSortsAndCapsTheTopCompanies", async () => {
  const f = new PageFixture();
  for (let ii = 1; ii <= 25; ii++) {
    await f.hold(`company-${ii}`, `Synthetic ${ii} holding`, "EQUITY", `SYNTH-${ii}`, ii, 10);
  }

  const chart = chartOf(model(f.result()));

  assertEquals(chart.companies.length, 25);
  assertEquals(top(chart).length, TOP_COMPANIES);
  assertEquals(top(chart)[0].label, "Synthetic company-25");
  assertEquals(top(chart)[19].label, "Synthetic company-6");
  for (let ii = 1; ii < chart.companies.length; ii++) {
    assert(chart.companies[ii - 1].total.cmp(chart.companies[ii].total) >= 0);
  }
  assertEquals(chart.companies.slice(0, 20), top(chart));
});

Deno.test("LookThroughViewPresenterTest.testLegendListsOnlyCategoriesWithAValue", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic direct company holding", "EQUITY", "SYNTH-CO", 1, 10);
  await f.hold("fund", "Synthetic fund holding", "FUND", null, 1, 100);
  const co = await f.instrument("company", "EQUITY", "SYNTH-CO");
  f.composition(f.instruments.get("fund")!, [f.row(co, "1")]);

  const coverage = model(f.result()).coverage!;

  assert(coverage.segments.some((s) => !s.nonzero));
  assertFalse(legend(coverage).length === 0);
  assert(legend(coverage).every((s) => s.nonzero));
  assertEquals(coverage.segments.filter((s) => s.nonzero), legend(coverage));
});

Deno.test("LookThroughViewPresenterTest.testEveryRowCarriesItsExactValueAndCategory", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic direct company holding", "EQUITY", "SYNTH-CO", 1, 10);

  const m = model(f.result());

  for (const row of m.rows) {
    if (row.kind === "COMPANY") {
      assertEquals(row.kind, "COMPANY");
      assertDec(row.total, row.direct.plus(row.indirect).toString());
    } else if (row.kind === "CATEGORY") {
      assertEquals(row.kind, "CATEGORY");
      assertDec(row.value, 0);
      assertDec(row.share, 0);
    } else if (row.kind === "EXCLUDED") {
      assertEquals(row.kind, "EXCLUDED");
    }
  }
});

Deno.test("LookThroughViewPresenterTest.testUnverifiedCompositionShowsIssuerWithNoticeAndPartialCoverage", async () => {
  const f = new PageFixture();
  await f.hold("unverified-fund", "Synthetic unverified fund", "FUND", null, 1, 100);
  const fund = await f.instrument("unverified-fund", "FUND", null);
  const issuer = await f.instrument("issuer", "EQUITY", "SYNTH-CO");
  f.unverifiedComposition(fund, [f.row(issuer, "1")]);

  const m = model(f.result());

  assertEquals(m.completeness, "PARTIAL");
  assert(m.unverifiedNotice != null);
  const row = company(m, "Synthetic issuer");
  assertDec(row.total, "10000");
  assertEquals(row.kind, "COMPANY");
});

Deno.test("LookThroughViewPresenterTest.testEmptyPortfolioIsReportedAsEmptyWithoutInventingCategories", () => {
  const m = model(new PageFixture().result());

  assert(m.empty);
  assertEquals(m.rows, []);
  assertEquals(m.denominator, null);
});

Deno.test("LookThroughViewPresenterTest.testKnownFundWithoutCompositionHasSpecificExplanation", async () => {
  const f = new PageFixture();
  await f.hold("missing-fund", "Synthetic missing fund", "FUND", null, 1, 100);
  const unresolved = category(model(f.result()), "UNRESOLVED");
  assertEquals(unresolved.label, Texts.LookThroughCategoryUnresolved);
  assertEquals(unresolved.details[0].note, Texts.LookThroughReasonMissingComposition);
});

Deno.test("LookThroughViewPresenterTest.testShortfallDoesNotLookLikeMissingClassification", async () => {
  const f = new PageFixture();
  await f.hold("partial-fund", "Synthetic partial fund", "FUND", null, 1, 100);
  f.composition(f.instruments.get("partial-fund")!, [
    f.row(await f.instrument("issuer", "EQUITY", "SYNTH-ISSUER"), "0.8"),
  ]);
  assertEquals(
    category(model(f.result()), "UNRESOLVED").details[0].note,
    Texts.LookThroughReasonCompositionShortfall,
  );
});

Deno.test("LookThroughViewPresenterTest.testCompleteDeclarationCannotValidateUnknownAllocationSemantics", async () => {
  const f = new PageFixture();
  await f.hold("unverified-fund", "Synthetic unverified fund", "FUND", null, 1, 100);
  const fund = f.instruments.get("unverified-fund")!;
  const issuer = await f.instrument("issuer", "EQUITY", "SYNTH-ISSUER");
  f.unverifiedComposition(fund, [f.row(issuer, "1")], "COMPLETE");
  assertEquals(model(f.result()).completeness, "PARTIAL");
});

Deno.test("LookThroughViewPresenterTest.testEqualResultsProduceEqualAndUniqueKeys", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic direct company holding", "EQUITY", "SYNTH-CO", 3, 10);
  await f.hold("first-fund", "Synthetic first fund holding", "FUND", null, 1, 100);
  await f.hold("second-fund", "Synthetic second fund holding", "FUND", null, 1, 100);

  const co = await f.instrument("company", "EQUITY", "SYNTH-CO");
  const cash = await f.instrument("cash", "CASH", null);

  f.composition(f.instruments.get("first-fund")!, [f.row(co, "0.4"), f.row(co, "0.3"), f.row(cash, "0.3")]);
  f.composition(f.instruments.get("second-fund")!, [f.row(co, "0.5"), f.row(missing(), "0.5")]);

  const result = f.result();
  const first = keyTexts(model(result).rows);
  const second = keyTexts(model(result).rows);

  assertEquals(first, second);
  assertEquals(first.length, new Set(first).size);

  // The same company held twice through one fund keeps two sources.
  const companyRow = company(model(result), "Synthetic company");
  assertEquals(companyRow.contributions.length, 4);
  companyRow.contributions.forEach((contribution) =>
    assertEquals(
      companyRow.key,
      rowKeyOf(...contribution.key.parts.slice(0, companyRow.key.parts.length)),
    )
  );
});

Deno.test("LookThroughViewPresenterTest.testDistinctCompaniesWithTheSameLabelKeepDistinctKeys", async () => {
  const f = new PageFixture();
  await f.instrument("first-company", "EQUITY", "SYNTH-FIRST", "Synthetic same name");
  await f.instrument("second-company", "EQUITY", "SYNTH-SECOND", "Synthetic same name");
  await f.hold("first-company", "Synthetic first holding", "EQUITY", "SYNTH-FIRST", 1, 10);
  await f.hold("second-company", "Synthetic second holding", "EQUITY", "SYNTH-SECOND", 2, 10);

  const rows = companies(model(f.result()));

  assertEquals(rows.length, 2);
  assertEquals(rows[0].label, rows[1].label);
  assertNotEquals(rowKeyText(rows[0].key), rowKeyText(rows[1].key));
});

const segment = (m: Model, kind: SegmentKind): Segment => m.coverage!.segments.find((s) => s.kind === kind)!;

Deno.test("LookThroughViewPresenterTest.testSummaryOfPartialCoverageCountsFundsAndSplitsCoverage", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic direct company holding", "EQUITY", "SYNTH-CO", 3, 10);
  await f.hold("first-fund", "Synthetic first fund holding", "FUND", null, 1, 100);
  await f.hold("second-fund", "Synthetic second fund holding", "FUND", null, 1, 100);

  const co = await f.instrument("company", "EQUITY", "SYNTH-CO");
  const cash = await f.instrument("cash", "CASH", null);
  const ungrouped = await f.instrument("ungrouped", "EQUITY", null);
  const nested = await f.instrument("nested-fund", "FUND", null);

  f.composition(f.instruments.get("first-fund")!, [
    f.row(co, "0.4"),
    f.row(cash, "0.1"),
    f.row(ungrouped, "0.2"),
    f.row(missing(), "0.3"),
  ]);
  f.composition(f.instruments.get("second-fund")!, [f.row(co, "0.5"), f.row(nested, "0.5")]);

  const m = model(f.result());
  const summary = m.summary;

  // 8000 of 23000 stay unresolved: the missing constituent and the nested fund without composition.
  const resolved = new Dec(1).minus(new Dec(8000).div(23000).toDecimalPlaces(6, Dec.ROUND_HALF_UP));
  assertDec(summary.resolvedShare, resolved.toString());
  assertEquals(
    summary.resolvedText,
    Values.Percent2.format(resolved.toDecimalPlaces(4, Dec.ROUND_DOWN).toNumber()),
  );
  assertDec(summary.topTenShare, new Dec(12000).div(23000).toDecimalPlaces(6, Dec.ROUND_HALF_UP).toString());
  assertEquals(summary.heldFunds, 2);
  assertEquals(summary.decomposedFunds, 2);
  assertEquals(summary.fundsText, "2 of 2");
  assert(summary.needsCompositions);
  assertStringIncludes(summary.valueText, Values.Money.format(money("EUR", 23000)));
  assertStringIncludes(summary.indicatorText, m.scopeText);
  assertStringIncludes(summary.indicatorText, m.denominatorText!);
  assertStringIncludes(summary.indicatorText, Texts.LookThroughNoticePartial);
  assertStringIncludes(summary.asOfText, Values.Date.format(VALUATION_DATE));

  assertDec(segment(m, "COMPANIES").value, "12000");
  assertDec(segment(m, "UNGROUPED_EQUITY").value, "2000");
  assertDec(segment(m, "CASH_OR_OTHER").value, "1000");
  assertDec(segment(m, "UNRESOLVED").value, "8000");
  assertEquals(m.coverage!.segments.length, 4);
  const fractions = sum(m.coverage!.segments.map((s) => s.fraction));
  assert(fractions.minus(1).abs().lt("0.00001"));

  assertEquals(m.decomposedShares.get(isinKey("SYNTH-first-fund")), Values.Percent.format(0.7));
  assertEquals(m.decomposedShares.get(isinKey("SYNTH-second-fund")), Values.Percent.format(0.5));
});

Deno.test("LookThroughViewPresenterTest.testTinyUnresolvedRemainderStaysVisibleAndNeverReadsAsFullCoverage", async () => {
  const f = new PageFixture();
  await f.hold("big-fund", "Synthetic big fund holding", "FUND", null, 1, 1_000_000);
  const co = await f.instrument("company", "EQUITY", "SYNTH-CO");
  f.composition(f.instruments.get("big-fund")!, [f.row(co, "0.999999"), f.row(missing(), "0.000001")]);

  const m = model(f.result());
  const unresolved = segment(m, "UNRESOLVED");

  assertDec(unresolved.value, "100");
  assert(unresolved.nonzero);
  assertEquals(unresolved.shareText, "< " + Values.Percent2.format(0.0001));
  assertNotEquals(m.summary.resolvedText, Values.Percent2.format(1));
  assertNotEquals(segment(m, "COMPANIES").shareText, Values.Percent2.format(1));
  assertNotEquals(m.decomposedShares.get(isinKey("SYNTH-big-fund")), Values.Percent.format(1));

  const coverage = m.coverage!;
  const w = widths(coverage, 200, 3);
  const index = coverage.segments.indexOf(unresolved);
  assert(w[index] >= 3);
  assertEquals(w.reduce((a, b) => a + b, 0), 200);
  for (let ii = 0; ii < w.length; ii++) assertEquals(w[ii] > 0, coverage.segments[ii].nonzero);
});

Deno.test("LookThroughViewPresenterTest.testMissingDenominatorWithholdsPercentagesAndNamesTheMissingValuation", async () => {
  const f = new PageFixture();
  await f.holdWithoutPrice("unpriced-company", "Synthetic unpriced holding", "EQUITY", "SYNTH-UNPRICED", 4);
  await f.hold("priced-company", "Synthetic priced holding", "EQUITY", "SYNTH-PRICED", 1, 100);

  const m = model(f.result());
  const summary = m.summary;

  assertEquals(summary.resolvedShare, null);
  assertEquals(summary.resolvedText, null);
  assertEquals(summary.topTenText, null);
  assertEquals(m.coverage, null);
  assertEquals(
    summary.valueText,
    format(Texts.LookThroughSummaryValueIncomplete, Values.Money.format(money("EUR", 10000))),
  );
  assert(summary.attention);
  assertStringIncludes(summary.indicatorText, Texts.LookThroughLabelNoDenominator);
  assertStringIncludes(summary.indicatorText, "Synthetic unpriced holding");
  assertStringIncludes(summary.indicatorText, Texts.LookThroughReasonMissingValuation);
});

Deno.test("LookThroughViewPresenterTest.testOnlyDirectHoldingsNeedNoComposition", async () => {
  const f = new PageFixture();
  // twenty companies, so that none exceeds the concentration threshold
  for (let ii = 0; ii < 20; ii++) {
    await f.hold(`company${ii}`, `Synthetic direct company holding ${ii}`, "EQUITY", `SYNTH-${ii}`, 1, 10);
  }

  const summary = model(f.result()).summary;

  assertFalse(summary.needsCompositions);
  assertFalse(summary.attention);
  assertEquals(summary.heldFunds, 0);
  assertEquals(summary.fundsText, null);
  assertEquals(summary.resolvedText, Values.Percent2.format(1));
});

Deno.test("LookThroughViewPresenterTest.testEmptyPortfolioHasNoCoverageAndNeedsNoComposition", () => {
  const m = model(new PageFixture().result());

  assert(m.empty);
  assertEquals(m.coverage, null);
  assertFalse(m.summary.needsCompositions);
  assertEquals(m.summary.fundsText, null);
  assertEquals(m.summary.resolvedText, null);
  assertEquals(m.decomposedShares.size, 0);
});

const companyId = (id: string): Identifier => identifier("synthetic:company", id);

function attributes(
  id: string,
  country: string | null,
  currency: string | null,
  sector: string | null,
  industry: string | null,
): CompanyAttributes {
  return {
    identity: companyId(id),
    country: country == null ? null : { value: country, source: "REGISTER", retrievedAt: RETRIEVED },
    currency: currency == null ? null : { value: currency, source: "PROVIDER", retrievedAt: RETRIEVED },
    sector: sector == null ? null : { value: sector, source: "PROVIDER", retrievedAt: RETRIEVED },
    industry: industry == null ? null : { value: industry, source: "PROVIDER", retrievedAt: RETRIEVED },
    marketCapMillions: null,
  };
}

function snapshotOf(waiting: readonly Identifier[], ...all: CompanyAttributes[]): Snapshot {
  return {
    ...emptySnapshot(),
    attributes: new Map(all.map((a) => [identifierKey(a.identity), a])),
    pending: waiting.length,
    waiting: new Set(waiting.map(identifierKey)),
  };
}

async function groupingResult(): Promise<LookThroughResult> {
  const f = new PageFixture();
  await f.hold("a", "Synthetic a", "EQUITY", "CO-A", 1, 100);
  await f.hold("b", "Synthetic b", "EQUITY", "CO-B", 1, 300);
  await f.hold("c", "Synthetic c", "EQUITY", "CO-C", 1, 50);
  await f.hold("d", "Synthetic d", "EQUITY", "CO-D", 1, 20);
  await f.hold("e", "Synthetic e", "EQUITY", "CO-E", 1, 10);
  return f.result();
}

const group = (m: Model, label: string): GroupRow => groups(m).find((r) => r.label === label)!;
const groups = (m: Model): GroupRow[] => m.rows.filter((r): r is GroupRow => r.kind === "GROUP");
const present = (result: LookThroughResult, grouping: Grouping, snapshot: Snapshot) =>
  new LookThroughViewPresenter().present(result, grouping, snapshot);

Deno.test("LookThroughViewPresenterTest.testCountryGroupsSumToTheCompanyExposureWithUnknownAndPending", async () => {
  const result = await groupingResult();
  const snapshot = snapshotOf(
    [companyId("CO-D")],
    attributes("CO-A", "US", null, null, null),
    attributes("CO-B", "US", null, null, null),
    attributes("CO-C", "DE", null, null, null),
    attributes("CO-D", null, null, null, null),
    attributes("CO-E", null, null, null, null),
  );

  const m = present(result, "COUNTRY", snapshot);
  const gs = groups(m);

  assertEquals(gs.length, 4);
  assertEquals(gs[0].key, rowKeyOf("group:country:US"));
  assertDec(gs[0].total, "40000");
  assertEquals(gs[0].companies.length, 2);
  assertEquals(gs[1].key, rowKeyOf("group:country:DE"));
  assertEquals(gs[2].groupKind, "UNKNOWN");
  assertEquals(gs[2].label, format(Texts.LookThroughGroupUnknown, 1));
  assertEquals(gs[3].groupKind, "PENDING");
  assertEquals(gs[3].label, format(Texts.LookThroughGroupPending, 1));

  const total = sum(gs.map((g) => g.total));
  assertDec(total, "48000");
  assertEquals(total.cmp(result.value("COMPANY")), 0);
  // the country tooltip names the source
  const detail = gs[0].companies[0].detail!;
  assertStringIncludes(detail, Texts.LookThroughAttributeSourceRegister);

  // the charts show the groups with their companies nested inside
  const chart = chartOf(m);
  assert(isGrouped(chart));
  assertEquals(top(chart).length, 4);
  assertEquals(chart.companies.length, 5);
});

Deno.test("LookThroughViewPresenterTest.testCompanyGroupingKeepsFlatRows", async () => {
  const result = await groupingResult();
  const m = present(result, "COMPANY", snapshotOf([]));
  assertEquals(groups(m), []);
  assertFalse(isGrouped(chartOf(m)));
  assertEquals(keyTexts(m.rows), keyTexts(model(result).rows));
});

Deno.test("LookThroughViewPresenterTest.testRegionsUseTheLensRegionTable", async () => {
  const result = await groupingResult();
  const snapshot = snapshotOf(
    [],
    attributes("CO-A", "US", null, null, null),
    attributes("CO-B", "DE", null, null, null),
    attributes("CO-C", "BR", null, null, null),
    attributes("CO-D", "ZZ", null, null, null),
    attributes("CO-E", null, null, null, null),
  );

  const regions = groups(present(result, "REGION", snapshot));
  const has = (key: string) => regions.some((r) => rowKeyText(r.key) === rowKeyText(rowKeyOf(key)));
  assert(has("group:region:north-america"));
  assert(has("group:region:latin-america"));
  assert(has("group:region:europe"));
  // a country that the table does not list is unknown, as is a missing country
  const unknown = regions.find((r) => r.groupKind === "UNKNOWN")!;
  assertEquals(unknown.count, 2);
});

Deno.test("LookThroughViewPresenterTest.testSectorsMapToGicsByNameAndKeepUnmatchedNames", async () => {
  const result = await groupingResult();
  const snapshot = snapshotOf(
    [],
    attributes("CO-A", null, null, "Information Technology", null),
    attributes("CO-B", null, null, "information technology", null),
    attributes("CO-C", null, null, "Technology", null),
    attributes("CO-D", null, null, "Invented sector", "Invented industry"),
    attributes("CO-E", null, null, null, "Invented industry"),
  );

  const m = present(result, "SECTOR", snapshot);
  const technology = groups(m).find((r) => rowKeyText(r.key) === rowKeyText(rowKeyOf("group:sector:45")))!;
  assertEquals(technology.count, 3);
  assertDec(technology.total, "45000");
  const invented = group(m, "Invented sector");
  assertEquals(invented.key, rowKeyOf("group:sector:name:invented sector"));
  assertEquals(groups(m)[groups(m).length - 1].groupKind, "UNKNOWN");

  const industries = groups(present(result, "INDUSTRY", snapshot));
  assert(industries.some((r) => r.label === "Invented industry" && r.count === 2));
});

Deno.test("LookThroughViewPresenterTest.testCurrencyGroupsAndStableKeysWhenEnrichmentMovesACompany", async () => {
  const result = await groupingResult();
  const before = present(
    result,
    "CURRENCY",
    snapshotOf(
      [companyId("CO-A")],
      attributes("CO-A", null, null, null, null),
      attributes("CO-B", null, "USD", null, null),
      attributes("CO-C", null, "USD", null, null),
      attributes("CO-D", null, "EUR", null, null),
      attributes("CO-E", null, "EUR", null, null),
    ),
  );
  const pending = groups(before).find((r) => r.groupKind === "PENDING")!;
  const companyKey = pending.companies[0].key;

  const after = present(
    result,
    "CURRENCY",
    snapshotOf(
      [],
      attributes("CO-A", null, "USD", null, null),
      attributes("CO-B", null, "USD", null, null),
      attributes("CO-C", null, "USD", null, null),
      attributes("CO-D", null, "EUR", null, null),
      attributes("CO-E", null, "EUR", null, null),
    ),
  );
  assert(groups(after).every((r) => r.groupKind === "REGULAR"));
  const usd = groups(after).find((r) => rowKeyText(r.key) === rowKeyText(rowKeyOf("group:currency:USD")))!;
  assert(usd.companies.some((r) => rowKeyText(r.key) === rowKeyText(companyKey)));
  // the key of the moved company, its contributions and the group stay equal
  assert(keyTexts(after.rows).includes(rowKeyText(companyKey)));
  assert(keyTexts(before.rows).includes(rowKeyText(rowKeyOf("group:currency:EUR"))));
  assert(keyTexts(after.rows).includes(rowKeyText(rowKeyOf("group:currency:EUR"))));
});

function split(id: string, period: string, ...entries: Entry[]): RevenueSplit {
  return revenueSplitOf(id, period, entries, RETRIEVED)!;
}

const entry = (label: string, member: string, percentage: string): Entry => ({
  label,
  member,
  percentage: new Dec(percentage),
});

Deno.test("LookThroughViewPresenterTest.testRevenueRegionSplitsCompaniesAndTotalsEqualTheCompanyExposure", async () => {
  const result = await groupingResult();
  const splits = new Map<string, RevenueSplit>();
  splits.set(
    identifierKey(companyId("CO-A")),
    split("CO-A", "2025-03-31", entry("United States", "country_US", "100")),
  );
  splits.set(
    identifierKey(companyId("CO-B")),
    split(
      "CO-B",
      "2025-06-30",
      entry("United States", "country_US", "60"),
      entry("Europe", "srt_EuropeMember", "40"),
    ),
  );
  // reported entries add up to 90 percent and are scaled
  splits.set(
    identifierKey(companyId("CO-C")),
    split("CO-C", "2025-06-30", entry("Germany", "country_DE", "45"), entry("Europe", "srt_EuropeMember", "45")),
  );
  const snapshot: Snapshot = {
    ...emptySnapshot(),
    revenue: splits,
    revenueWaiting: new Set([identifierKey(companyId("CO-E"))]),
  };

  const m = present(result, "REVENUE_REGION", snapshot);
  const gs = groups(m);
  assertEquals(gs.length, 5);

  const us = gs[0];
  assertEquals(us.key, rowKeyOf("group:revenue_region:US"));
  assertDec(us.total, "28000");
  assertEquals(us.companies.length, 2);
  // 60 percent of the company with 30000 and the whole company with 10000
  assertDec(us.companies[0].total, "18000");
  assertDec(us.companies[1].total, "10000");
  const europe = gs[1];
  assertEquals(europe.key, rowKeyOf("group:revenue_region:region:R10"));
  assertDec(europe.total, "14500");
  assertDec(gs[2].total, "2500");
  assertEquals(gs[3].groupKind, "UNKNOWN");
  assertEquals(gs[3].label, format(Texts.LookThroughGroupNoRevenue, 1));
  assertDec(gs[3].total, "2000");
  assertEquals(gs[4].groupKind, "PENDING");
  assertDec(gs[4].total, "1000");

  const total = sum(gs.map((g) => g.total));
  assertDec(total, "48000");
  assertEquals(total.cmp(result.value("COMPANY")), 0);

  // parts of one company add up to its exposure, also direct and indirect and the contributions
  const parts = gs.flatMap((g) => g.companies).filter((r) => r.label === "Synthetic b");
  assertEquals(parts.length, 2);
  assertDec(sum(parts.map((r) => r.total)), "30000");
  assertDec(sum(parts.map((r) => r.direct)), "30000");
  assertDec(sum(parts.flatMap((r) => r.contributions).map((c: ContributionRow) => c.value)), "30000");
  assertStringIncludes(parts[0].detail!, Values.Percent2.format(0.6));

  // company keys are unique per group, so selection and expansion work
  const all = keyTexts(m.rows);
  assertEquals(all.length, new Set(all).size);
  const scaled = gs[2].companies[0];
  assertStringIncludes(scaled.detail!, Values.Percent2.format(0.9));

  // the coverage notice states the share with revenue data and the periods
  const notice = m.summary.indicatorText;
  assertStringIncludes(notice, Values.Percent2.format(0.9375));
  assertStringIncludes(notice, Values.Date.format("2025-03-31"));
  assertStringIncludes(notice, Values.Date.format("2025-06-30"));
  assertStringIncludes(notice, format(Texts.LookThroughRevenueIncomplete, 1));

  // the charts nest the allocated parts in their groups, each with its own key
  const chart = chartOf(m);
  assert(isGrouped(chart));
  assertEquals(top(chart).length, 5);
  assertEquals(chart.companies.length, 7);
});

Deno.test("LookThroughViewPresenterTest.testRevenueRegionFallsBackToTheHeadquartersCountry", async () => {
  const result = await groupingResult();
  const splits = new Map<string, RevenueSplit>();
  splits.set(
    identifierKey(companyId("CO-A")),
    split("CO-A", "2025-03-31", entry("United States", "country_US", "100")),
  );
  // CO-B and CO-C have no revenue data but a country, CO-D neither, CO-E is still waiting
  const base = snapshotOf([], attributes("CO-B", "DE", null, null, null), attributes("CO-C", "US", null, null, null));
  const snapshot: Snapshot = {
    ...emptySnapshot(),
    attributes: base.attributes,
    revenue: splits,
    revenueWaiting: new Set([identifierKey(companyId("CO-E"))]),
  };

  const m = present(result, "REVENUE_REGION", snapshot);
  const gs = groups(m);
  assertEquals(gs.length, 4);

  // DE holds the whole company CO-B, US the revenue part of CO-A and the fallback of CO-C
  const de = gs[0];
  assertEquals(de.key, rowKeyOf("group:revenue_region:DE"));
  assertDec(de.total, "30000");
  assertStringIncludes(
    de.companies[0].detail!,
    format(Texts.LookThroughDetailRevenueFallback, Values.Percent2.format(1)),
  );
  const us = gs[1];
  assertDec(us.total, "15000");
  assertEquals(us.companies.length, 2);
  const fallbackText = format(Texts.LookThroughDetailRevenueFallback, Values.Percent2.format(1));
  assertEquals(us.companies.filter((r) => r.detail === fallbackText).length, 1);
  assertEquals(gs[2].groupKind, "UNKNOWN");
  assertDec(gs[2].total, "2000");
  assertEquals(gs[3].groupKind, "PENDING");

  const total = sum(gs.map((g) => g.total));
  assertEquals(total.cmp(result.value("COMPANY")), 0);

  // the notice splits the company exposure into revenue, fallback and no data
  const notice = m.summary.indicatorText;
  assertStringIncludes(
    notice,
    format(
      Texts.LookThroughRevenueCoverage,
      Values.Percent2.format(10000 / 48000),
      Values.Percent2.format(35000 / 48000),
      Values.Percent2.format(3000 / 48000),
      Values.Date.format("2025-03-31"),
    ),
  );
});

Deno.test("LookThroughViewPresenterTest.testRevenueRegionWithoutAnyDataKeepsAllCompaniesUnallocated", async () => {
  const result = await groupingResult();
  const m = present(result, "REVENUE_REGION", emptySnapshot());
  const gs = groups(m);
  assertEquals(gs.length, 1);
  assertEquals(gs[0].groupKind, "UNKNOWN" as GroupKind);
  assertDec(gs[0].total, "48000");
  assertStringIncludes(m.summary.indicatorText, Texts.LookThroughRevenueCoverageNone);
});

Deno.test("LookThroughViewPresenterTest.testOverlapMatrixOfTwoFundsAndItsTooltip", async () => {
  const f = new PageFixture();
  const x = await f.instrument("x", "EQUITY", "CO-X", "Synthetic X");
  const y = await f.instrument("y", "EQUITY", "CO-Y", "Synthetic Y");
  const a = await f.instrument("fund-a", "FUND", null);
  const b = await f.instrument("fund-b", "FUND", null);
  await f.hold("fund-a", "Fund A", "FUND", null, 20, 100);
  await f.hold("fund-b", "Fund B", "FUND", null, 10, 100);
  f.composition(a, [f.row(x, "0.05"), f.row(y, "0.02")]);
  f.composition(b, [f.row(x, "0.03"), f.row(y, "0.04")]);

  const matrix = LookThroughOverlapModel.of(FundOverlap.of(f.result()));

  assertFalse(matrix.isEmpty());
  assertEquals(matrix.size(), 2);
  assertEquals(matrix.name(0), "Fund A");
  assertEquals(matrix.name(1), "Fund B");
  const cell = matrix.cell(0, 1)!;
  assertEquals(cell.text, Values.Percent2.format(0.05));
  assert(Math.abs(cell.shade - 1) < 1e-9);
  assertEquals(cell.text, matrix.cell(1, 0)!.text);
  assertEquals(cell.detail, format(Texts.LookThroughOverlapSharedCount, 2));
  const lines = cell.tooltip.split("\n");
  assertEquals(lines[0], "Fund A / Fund B");
  assert(lines[1].endsWith(cell.text));
  assertEquals(lines[lines.length - 2], "Synthetic X: " + Values.Percent2.format(0.03));
  assertEquals(lines[lines.length - 1], "Synthetic Y: " + Values.Percent2.format(0.02));
  assertEquals(matrix.excludedText(), null);
});

Deno.test("LookThroughViewPresenterTest.testOverlapNeedsTwoDecomposedFundsAndNamesTheOthers", async () => {
  const f = new PageFixture();
  const x = await f.instrument("x", "EQUITY", "CO-X");
  const a = await f.instrument("fund-a", "FUND", null);
  await f.instrument("fund-b", "FUND", null);
  await f.hold("fund-a", "Fund A", "FUND", null, 20, 100);
  await f.hold("fund-b", "Fund B", "FUND", null, 10, 100);
  f.composition(a, [f.row(x, "0.5")]);

  const matrix = LookThroughOverlapModel.of(FundOverlap.of(f.result()));

  assert(matrix.isEmpty());
  assertEquals(matrix.excludedText(), format(Texts.LookThroughOverlapExcluded, "Fund B"));
});

Deno.test("LookThroughViewPresenterTest.testLargestCompanyOfEvenlySpreadCompanies", async () => {
  const f = new PageFixture();
  for (let ii = 0; ii < 100; ii++) await f.hold(`c${ii}`, `Synthetic c${ii}`, "EQUITY", `CO-${ii}`, 1, 100);

  const summary = model(f.result()).summary;

  const largest = summary.largest!;
  assertDec(largest.share, "0.01");
  assertEquals(largest.shareText, Values.Percent2.format(0.01));
  assertFalse(summary.indicatorText.includes(Texts.LookThroughNoticeConcentration));
});

Deno.test("LookThroughViewPresenterTest.testLargestCompanyAboveTenPercentIsDominant", async () => {
  const f = new PageFixture();
  await f.hold("big", "Synthetic big holding", "EQUITY", "SYNTH-BIG", 1, 12);
  for (let ii = 0; ii < 88; ii++) await f.hold(`c${ii}`, `Synthetic holding ${ii}`, "EQUITY", `SYNTH-${ii}`, 1, 1);

  assert(model(f.result()).summary.largestDominant);
});

Deno.test("LookThroughViewPresenterTest.testLargestCompanyBelowTenPercentIsNotDominant", async () => {
  const f = new PageFixture();
  await f.hold("small", "Synthetic small holding", "EQUITY", "SYNTH-SMALL", 1, 8);
  for (let ii = 0; ii < 92; ii++) await f.hold(`c${ii}`, `Synthetic holding ${ii}`, "EQUITY", `SYNTH-${ii}`, 1, 1);

  assertFalse(model(f.result()).summary.largestDominant);
});

Deno.test("LookThroughViewPresenterTest.testConcentrationOfEvenlySpreadCompaniesIsTheirCount", async () => {
  const f = new PageFixture();
  for (let ii = 0; ii < 100; ii++) await f.hold(`c${ii}`, `Synthetic c${ii}`, "EQUITY", `CO-${ii}`, 1, 100);

  const effective = model(f.result()).summary.effective!;

  assert(Math.abs(effective.value.toNumber() - 100) < 1e-9);
  assertEquals(effective.companies, 100);
  assertEquals(effective.text, format(Texts.LookThroughSummaryConcentrationValue, 100, 100));
  assertEquals(effective.tooltip, format(Texts.LookThroughSummaryConcentrationTooltip, 100, 100));
  assertEquals(effective.text, "like ~100 equal companies");
});

Deno.test("LookThroughViewPresenterTest.testConcentrationTooltipExplainsTheCalculationWithTwoExamples", async () => {
  const f = new PageFixture();
  await f.hold("a", "Synthetic a", "EQUITY", "CO-A", 1, 100);
  await f.hold("b", "Synthetic b", "EQUITY", "CO-B", 1, 100);

  const tooltip = model(f.result()).summary.effective!.tooltip;

  // The evenly split example reads 3, the 50/25/25 split about 2.67.
  assertStringIncludes(tooltip, "0.3333");
  assertStringIncludes(tooltip, "0.5");
  assertStringIncludes(tooltip, "0.25");
  assertStringIncludes(tooltip, "2.67");
  // Direction and the basis stay named.
  assertStringIncludes(tooltip, "smaller");
  assertStringIncludes(tooltip, "concentration");
});

Deno.test("LookThroughViewPresenterTest.testConcentrationUsesSharesOfCompanyExposure", async () => {
  const f = new PageFixture();
  await f.hold("big", "Synthetic big", "EQUITY", "CO-BIG", 1, 120);
  for (let ii = 0; ii < 88; ii++) await f.hold(`s${ii}`, `Synthetic s${ii}`, "EQUITY", `CO-S${ii}`, 1, 10);
  await f.hold("cash", "Synthetic cash", "CASH", null, 1, 500);

  const effective = model(f.result()).summary.effective!;

  // 12 % big, 88 times 1 % of the company exposure: 1 / (0.12^2 + 88 * 0.01^2)
  assert(Math.abs(effective.value.toNumber() - 1 / (0.0144 + 88 * 0.0001)) < 1e-6);
  assertEquals(effective.companies, 89);
  assertEquals(effective.text, format(Texts.LookThroughSummaryConcentrationValue, 43, 89));
});

Deno.test("LookThroughViewPresenterTest.testConcentrationIsWithheldWithoutCompanyExposure", async () => {
  const f = new PageFixture();
  await f.hold("cash", "Synthetic cash", "CASH", null, 1, 100);

  assertEquals(model(f.result()).summary.effective, null);
});

Deno.test("LookThroughViewPresenterTest.testListedConstituentWithoutClassificationIsAssumedCompany", async () => {
  const f = new PageFixture();
  await f.hold("fund", "Synthetic fund holding", "FUND", null, 1, 100);
  const verified = await f.instrument("verified", "EQUITY", "CO-V");
  const listed: CompositionInstrument = { label: "Synthetic listed", identifiers: { ISIN: "QS0000000017" } };
  f.resolutions.set(instrumentKey(listed), await resolve(listed, [], () => Promise.resolve([]), () => true));
  const etf: CompositionInstrument = { label: "Synthetic World UCITS ETF", identifiers: { ISIN: "QS0000000025" } };
  f.resolutions.set(instrumentKey(etf), await resolve(etf, [], () => Promise.resolve([]), () => true));
  f.composition(f.instruments.get("fund")!, [f.row(verified, "0.5"), f.row(listed, "0.4"), f.row(etf, "0.1")]);

  const m = model(f.result());

  const assumed = company(m, "Synthetic listed");
  assertDec(assumed.total, "4000");
  assert(assumed.contributions[0].sourceText.endsWith(Texts.LookThroughSourceAssumed));
  assertFalse(company(m, "Synthetic verified").contributions[0].sourceText.includes(Texts.LookThroughSourceAssumed));
  assertDec(category(m, "UNRESOLVED").value, "1000");
  assertEquals(m.assumedCompanies, format(Texts.LookThroughStatusAssumedCompanies, 1, Values.Percent2.format(0.4)));
});

Deno.test("LookThroughViewPresenterTest.testCompanyAboveTenPercentIsNamedByTheAttentionIndicator", async () => {
  const f = new PageFixture();
  await f.hold("big", "Synthetic big", "EQUITY", "CO-BIG", 1, 120);
  for (let ii = 0; ii < 88; ii++) await f.hold(`s${ii}`, `Synthetic s${ii}`, "EQUITY", `CO-S${ii}`, 1, 10);

  const summary = model(f.result()).summary;

  const largest = summary.largest!;
  assertEquals(largest.name, "Synthetic big");
  assertDec(largest.share, "0.12");
  assertEquals(largest.shareText, Values.Percent2.format(0.12));
  assert(summary.attention);
  assertStringIncludes(
    summary.indicatorText,
    format(Texts.LookThroughNoticeConcentration, "Synthetic big", Values.Percent2.format(0.12)),
  );
});

Deno.test("LookThroughViewPresenterTest.testLargestCompanyIsWithheldWithoutCompanyExposure", async () => {
  const f = new PageFixture();
  await f.hold("cash", "Synthetic cash", "CASH", null, 1, 100);

  assertEquals(model(f.result()).summary.largest, null);
});
