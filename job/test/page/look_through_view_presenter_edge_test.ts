// Edge cases of the presenter that the Java suite reached through the page tests: texts of every unresolved reason and
// lookup outcome, the net cash row, the widths of a degenerate bar and the decomposed fractions.
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { emptySnapshot, type Snapshot } from "../../src/core/company_enrichment_service.ts";
import { Dec } from "../../src/core/decimal.ts";
import type { InstrumentResolution, LookupStatus, ResolutionReason } from "../../src/core/instrument_evidence.ts";
import { identifier } from "../../src/core/instrument_evidence.ts";
import { identifierKey, instrumentKey } from "../../src/core/look_through_result.ts";
import { identifiersKey } from "../../src/core/session_composition_store.ts";
import {
  chart,
  type Coverage,
  decomposedFractions,
  directFraction,
  type GroupRow,
  LookThroughViewPresenter,
  lookupText,
  type Segment,
  widths,
} from "../../src/page/look_through_view_presenter.ts";
import * as Texts from "../../src/page/texts.ts";
import { assertDec } from "../support/decimal.ts";
import { PageFixture } from "../support/page_fixture.ts";

const resolutionOf = (
  label: string,
  reason: ResolutionReason,
  lookupStatus: LookupStatus = "NOT_NEEDED",
): InstrumentResolution => ({
  source: { label, identifiers: { "synthetic:instrument": label } },
  state: "UNRESOLVED",
  reason,
  instrument: null,
  classification: null,
  company: null,
  evidence: [],
  lookupStatus,
});

const segment = (fraction: string, nonzero: boolean): Segment => ({
  kind: "COMPANIES",
  label: "Synthetic",
  value: new Dec(fraction),
  valueText: "",
  fraction: new Dec(fraction),
  shareText: "",
  nonzero,
});

Deno.test("LookThroughViewPresenter.widths: nothing to share out, and more minimums than width", () => {
  const coverage = (...fractions: [string, boolean][]): Coverage => ({
    segments: fractions.map(([fraction, nonzero]) => segment(fraction, nonzero)),
  });

  assertEquals(widths(coverage(["1", true]), 0, 3), [0]);
  assertEquals(widths(coverage(["0", false], ["0", false]), 10, 3), [0, 0]);
  // three segments of one unit each cannot fit into one unit: the widths stay at the minimum
  assertEquals(widths(coverage(["0.4", true], ["0.3", true], ["0.3", true]), 1, 1), [1, 1, 1]);
  // positive segments that add up to more than the securities value are scaled to their own sum
  assertEquals(widths(coverage(["0.8", true], ["0.4", true]), 120, 1), [80, 40]);
});

Deno.test("LookThroughViewPresenter.directFraction: a company without value has no direct part", () => {
  const entry = {
    key: { parts: [] },
    label: "Synthetic",
    direct: new Dec(0),
    indirect: new Dec(0),
    total: new Dec(0),
    shareText: null,
    detail: null,
  };
  assertEquals(directFraction(entry), 0);
  assertEquals(directFraction({ ...entry, direct: new Dec(1), total: new Dec(4) }), 0.25);
});

Deno.test("LookThroughViewPresenter.lookupText: the outcome of the classification lookup", () => {
  const unresolved = (label: string, status: LookupStatus) =>
    lookupText(resolutionOf(label, "UNKNOWN_CLASSIFICATION", status), "fallback");

  assertEquals(unresolved("Synthetic", "FAILED"), Texts.LookThroughReasonLookupFailed);
  for (const status of ["BUDGET_EXHAUSTED", "BACKOFF", "LOOKUP_LIMIT", "NOT_RETRIEVED"] as const) {
    assertEquals(unresolved("Synthetic", status), Texts.LookThroughReasonLookupPending);
  }
  assertEquals(unresolved("Synthetic company", "ATTEMPTED"), Texts.LookThroughReasonNoClassificationFound);
  assertEquals(unresolved("Synthetic World UCITS ETF", "ATTEMPTED"), Texts.LookThroughReasonNameNotCompany);
  assertEquals(unresolved("Synthetic", "NOT_NEEDED"), "fallback");
  assertEquals(unresolved("Synthetic", "NO_IDENTIFIERS"), "fallback");
});

Deno.test("LookThroughViewPresenter: every reason of an unresolved constituent has its own text", async () => {
  const expected: [ResolutionReason, LookupStatus, string][] = [
    ["MISSING_IDENTIFIERS", "NOT_NEEDED", Texts.LookThroughReasonMissingIdentifiers],
    ["MISSING_IDENTITY", "NOT_NEEDED", Texts.LookThroughReasonMissingIdentity],
    ["MISSING_IDENTITY", "FAILED", Texts.LookThroughReasonLookupFailed],
    ["AMBIGUOUS_IDENTITY", "NOT_NEEDED", Texts.LookThroughReasonAmbiguousIdentity],
    ["UNKNOWN_CLASSIFICATION", "NOT_NEEDED", Texts.LookThroughReasonUnknownClassification],
    ["AMBIGUOUS_CLASSIFICATION", "NOT_NEEDED", Texts.LookThroughReasonAmbiguousClassification],
    ["MISSING_COMPANY", "NOT_NEEDED", Texts.LookThroughReasonMissingCompany],
    ["AMBIGUOUS_COMPANY", "NOT_NEEDED", Texts.LookThroughReasonAmbiguousCompany],
  ];
  for (const [reason, status, text] of expected) {
    const f = new PageFixture();
    await f.hold("fund", "Synthetic fund holding", "FUND", null, 1, 100);
    const constituent = resolutionOf(`Synthetic ${reason}`, reason, status).source;
    f.resolutions.set(instrumentKey(constituent), resolutionOf(`Synthetic ${reason}`, reason, status));
    f.composition("fund", [f.row(constituent, "1")]);

    const model = new LookThroughViewPresenter().present(f.result());

    const unresolvedRow = model.rows.find((r) => r.kind === "CATEGORY" && r.category === "UNRESOLVED")!;
    assertEquals(unresolvedRow.kind === "CATEGORY" ? unresolvedRow.details[0].note : "", text, `${reason} ${status}`);
  }
});

Deno.test("LookThroughViewPresenter: net cash of funds is its own row that reconciles the companies", async () => {
  const f = new PageFixture();
  await f.hold("fund", "Synthetic fund holding", "FUND", null, 1, 100);
  const company = await f.instrument("company", "EQUITY", "SYNTH-CO");
  const cash = { label: "Synthetic cash row", identifiers: {} };
  f.composition("fund", [f.row(company, "1.03"), f.row(cash, "-0.035"), f.row(cash, "0.005")]);

  const result = f.result();
  const model = new LookThroughViewPresenter().present(result);
  const row = model.rows.find((r) => r.kind === "CATEGORY" && r.category === "NET_CASH");

  assert(row != null && row.kind === "CATEGORY");
  assertEquals(row.label, Texts.LookThroughCategoryNetCash);
  assert(row.value.lt(0));
  assertDec(result.total(), String(result.valuation.valuedSubset.amount));

  const fractions = decomposedFractions(result);
  assertEquals([...fractions.keys()], [identifiersKey({ ISIN: "SYNTH-fund" })]);
  assert(fractions.get(identifiersKey({ ISIN: "SYNTH-fund" }))!.gt(0));
});

Deno.test("LookThroughViewPresenter: the source of an attribute is named in the tooltip", async () => {
  const f = new PageFixture();
  await f.hold("a", "Synthetic a", "EQUITY", "CO-A", 1, 100);
  const result = f.result();
  const company = identifier("synthetic:company", "CO-A");
  const attribute = (source: "REGISTER" | "PROVIDER" | "ISIN_PREFIX") => ({
    value: "US",
    source,
    retrievedAt: "2026-01-16T12:00:00Z",
  });
  const detail = (grouping: "COUNTRY" | "REGION", country: ReturnType<typeof attribute>) => {
    const snapshot: Snapshot = {
      ...emptySnapshot(),
      attributes: new Map([[identifierKey(company), {
        identity: company,
        country,
        currency: null,
        sector: null,
        industry: null,
        marketCapMillions: null,
      }]]),
    };
    const model = new LookThroughViewPresenter().present(result, grouping, snapshot);
    return (model.rows.find((r): r is GroupRow => r.kind === "GROUP")!).companies[0].detail;
  };

  assertStringIncludes(detail("COUNTRY", attribute("ISIN_PREFIX"))!, Texts.LookThroughAttributeSourceIsinPrefix);
  assertStringIncludes(detail("REGION", attribute("PROVIDER"))!, Texts.LookThroughAttributeSourceProvider);
  assertEquals(chart(new LookThroughViewPresenter().present(result)).groups, []);
});
