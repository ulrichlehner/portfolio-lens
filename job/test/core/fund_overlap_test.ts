// Port of FundOverlapTest: the pairwise overlap of decomposed funds on invented compositions.
import { assert, assertEquals, assertFalse, assertThrows } from "@std/assert";
import { type Constituent, type FundComposition, providerAccount } from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { Dec } from "../../src/core/decimal.ts";
import { FundOverlap, sharedCount } from "../../src/core/fund_overlap.ts";
import type { HeldInstrument } from "../../src/core/held_instrument.ts";
import {
  identifier,
  instrumentEvidence,
  type InstrumentResolution,
  provenance as provenanceOf,
} from "../../src/core/instrument_evidence.ts";
import type { AssetType } from "../../src/core/instrument_kind.ts";
import { resolve } from "../../src/core/instrument_resolver.ts";
import { calculate as calculateLookThrough } from "../../src/core/look_through_engine.ts";
import { identifierKey, instrumentKey } from "../../src/core/look_through_result.ts";
import { money } from "../../src/core/money.ts";
import { type Position, SecuritiesValuation } from "../../src/core/securities_valuation.ts";
import { assertDec } from "../support/decimal.ts";

const DATE = "2026-01-31";
const RETRIEVED = "2026-02-01T12:00:00Z";
const SOURCE = providerAccount("synthetic", "test");

/** The state of one Java test instance: the maps and positions the helpers fill. */
class Fixture {
  readonly owned = new Map<string, InstrumentResolution>();
  readonly resolutions = new Map<string, InstrumentResolution>();
  readonly compositions = new Map<string, FundComposition>();
  readonly positions: Position[] = [];

  async instrument(id: string, type: AssetType | null, company: string | null): Promise<CompositionInstrument> {
    const instrument: CompositionInstrument = { label: "Synthetic " + id, identifiers: { "synthetic:instrument": id } };
    const provenance = provenanceOf(SOURCE, "record-" + id, RETRIEVED);
    const evidence = instrumentEvidence(
      instrument.identifiers,
      { value: identifier("synthetic:instrument", id), provenance },
      type == null ? null : { value: type, provenance },
      company == null ? null : { value: identifier("synthetic:company", company), provenance },
    );
    this.resolutions.set(
      instrumentKey(instrument),
      await resolve(instrument, [evidence], () => {
        throw new Error("No network or enrichment during calculation");
      }, () => false),
    );
    return instrument;
  }

  holding(name: string, instrument: CompositionInstrument, amount: number): HeldInstrument {
    const security: HeldInstrument = { uuid: crypto.randomUUID(), name, currencyCode: "EUR", identifiers: {} };
    this.positions.push({ security, shares: new Dec(1), value: money("EUR", amount) });
    this.owned.set(security.uuid, this.resolutions.get(instrumentKey(instrument))!);
    return security;
  }

  row(instrument: CompositionInstrument, weight: string): Constituent {
    return { instrument, weight };
  }

  composition(fund: CompositionInstrument, ...rows: Constituent[]): void {
    this.compositions.set(identifierKey(this.resolutions.get(instrumentKey(fund))!.instrument!), {
      provenance: {
        source: SOURCE,
        fund,
        retrievedAt: RETRIEVED,
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator: "TOTAL_FUND_NAV",
      exposureBasis: "PHYSICAL_HOLDINGS",
      completeness: "UNKNOWN",
      constituents: rows,
    });
  }

  calculate(merged: ReadonlyMap<string, string> | null = null): FundOverlap {
    const total = this.positions.reduce((sum, position) => sum + position.value.amount, 0);
    const valuation = new SecuritiesValuation(DATE, this.positions, [], money("EUR", total));
    const result = calculateLookThrough(valuation, this.owned, this.resolutions, this.compositions, new Map());
    return FundOverlap.of(merged == null ? result : result.merged(merged));
  }
}

Deno.test("FundOverlapTest.testSumOfSmallerWeightsAndSharedCount", async () => {
  const f = new Fixture();
  const x = await f.instrument("x", "EQUITY", "company-x");
  const y = await f.instrument("y", "EQUITY", "company-y");
  const a = await f.instrument("fund-a", "FUND", null);
  const b = await f.instrument("fund-b", "FUND", null);
  f.holding("Fund A", a, 20000);
  f.holding("Fund B", b, 10000);
  f.composition(a, f.row(x, "0.05"), f.row(y, "0.02"));
  f.composition(b, f.row(x, "0.03"), f.row(y, "0.04"));

  const overlap = f.calculate();

  assertEquals(overlap.funds.length, 2);
  assertEquals(overlap.funds[0].name, "Fund A");
  const pair = overlap.pair(0, 1);
  assertDec(pair.overlap, "0.05");
  assertEquals(sharedCount(pair), 2);
  // X contributes 0.03, Y 0.02
  assertEquals(pair.shared[0].label, "Synthetic x");
  assertDec(pair.shared[0].overlap, "0.03");
  assertDec(pair.shared[1].overlap, "0.02");
  assertEquals(pair, overlap.pair(1, 0));
  assert(overlap.excluded.length === 0);
});

Deno.test("FundOverlapTest.testFundWithoutCompositionIsExcluded", async () => {
  const f = new Fixture();
  const x = await f.instrument("x", "EQUITY", "company-x");
  const a = await f.instrument("fund-a", "FUND", null);
  const b = await f.instrument("fund-b", "FUND", null);
  const missing = await f.instrument("fund-missing", "FUND", null);
  f.holding("Fund A", a, 10000);
  f.holding("Fund B", b, 10000);
  const excluded = f.holding("Fund Missing", missing, 10000);
  f.composition(a, f.row(x, "0.5"));
  f.composition(b, f.row(x, "0.25"));

  const overlap = f.calculate();

  assertEquals(overlap.funds.length, 2);
  assertEquals(overlap.excluded, [excluded]);
  assertDec(overlap.pair(0, 1).overlap, "0.25");
});

Deno.test("FundOverlapTest.testNestedFundCountsForTheHeldFundAndDirectHoldingsAreIgnored", async () => {
  const f = new Fixture();
  const x = await f.instrument("x", "EQUITY", "company-x");
  const z = await f.instrument("z", "EQUITY", "company-z");
  const inner = await f.instrument("inner", "FUND", null);
  const outer = await f.instrument("outer", "FUND", null);
  const other = await f.instrument("other", "FUND", null);
  f.holding("Direct", x, 50000);
  f.holding("Outer", outer, 10000);
  f.holding("Other", other, 10000);
  f.composition(outer, f.row(inner, "0.5"), f.row(x, "0.1"), f.row(z, "0.2"));
  f.composition(inner, f.row(x, "0.4"));
  f.composition(other, f.row(x, "0.25"), f.row(z, "0.1"));

  const overlap = f.calculate();

  assertEquals(overlap.funds.length, 2);
  // outer holds X at 0.1 + 0.5 * 0.4 = 0.3, other at 0.25; Z 0.2 against 0.1
  const pair = overlap.pair(0, 1);
  assertDec(pair.overlap, "0.35");
  assertEquals(sharedCount(pair), 2);
  assertDec(pair.shared[0].overlap, "0.25");
});

Deno.test("FundOverlapTest.testDisjointFundsAndSingleFund", async () => {
  const f = new Fixture();
  const x = await f.instrument("x", "EQUITY", "company-x");
  const y = await f.instrument("y", "EQUITY", "company-y");
  const a = await f.instrument("fund-a", "FUND", null);
  const b = await f.instrument("fund-b", "FUND", null);
  f.holding("Fund A", a, 10000);
  f.composition(a, f.row(x, "0.5"));

  assertEquals(f.calculate().funds.length, 1);

  f.holding("Fund B", b, 10000);
  f.composition(b, f.row(y, "0.5"));

  const pair = f.calculate().pair(0, 1);
  assertDec(pair.overlap, "0");
  assertEquals(sharedCount(pair), 0);
});

// Plain-named tests for the branches the Java tests do not reach.

Deno.test("fund overlap: listings of one legal entity overlap as one company", async () => {
  const f = new Fixture();
  const classA = await f.instrument("class-a", "EQUITY", "class-a");
  const classC = await f.instrument("class-c", "EQUITY", "class-c");
  const a = await f.instrument("fund-a", "FUND", null);
  const b = await f.instrument("fund-b", "FUND", null);
  f.holding("Fund A", a, 20000);
  f.holding("Fund B", b, 10000);
  f.composition(a, f.row(classA, "0.3"), f.row(classC, "0.2"));
  f.composition(b, f.row(classC, "0.4"));

  const lei = "SYNTHETIC0000000000LEI";
  const overlap = f.calculate(
    new Map([[identifierKey(identifier("synthetic:company", "class-a")), lei], [
      identifierKey(identifier("synthetic:company", "class-c")),
      lei,
    ]]),
  );

  const pair = overlap.pair(0, 1);
  assertDec(pair.overlap, "0.4");
  assertEquals(sharedCount(pair), 1);
  // class C is the larger listing, so it leads and names the company
  assertEquals(pair.shared[0].label, "Synthetic class-c");
});

Deno.test("fund overlap: a fund without value is left out, and a fund has no overlap with itself", async () => {
  const f = new Fixture();
  const x = await f.instrument("x", "EQUITY", "company-x");
  const a = await f.instrument("fund-a", "FUND", null);
  const b = await f.instrument("fund-b", "FUND", null);
  const empty = await f.instrument("fund-empty", "FUND", null);
  f.holding("Fund A", a, 10000);
  f.holding("Fund B", b, 10000);
  f.holding("Fund Empty", empty, 0);
  f.composition(a, f.row(x, "0.5"));
  f.composition(b, f.row(x, "0.5"));
  f.composition(empty, f.row(x, "0.5"));

  const overlap = f.calculate();

  assertEquals(overlap.funds.map((fund) => fund.name), ["Fund A", "Fund B"]);
  assertThrows(() => overlap.pair(1, 1), RangeError);
  assertFalse(overlap.withoutCompanies(overlap.funds[0].security));
});
