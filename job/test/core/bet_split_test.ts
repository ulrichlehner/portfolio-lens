// Port of BetSplitTest: the split of the instruments into core and bets (spec bet-scoreboard: Core and bets, Core
// setting, Bet groups). The overlap tests move with the look-through in phase 3.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { BetSettings } from "../../src/core/bet_settings.ts";
import {
  betSplit,
  type Candidate,
  CORE_KEY,
  overlaps as overlapsWith,
  uncomparedCount,
} from "../../src/core/bet_split.ts";
import { providerAccount } from "../../src/core/composition.ts";
import type { CompositionInstrument } from "../../src/core/composition_instrument.ts";
import { Dec } from "../../src/core/decimal.ts";
import { FundOverlap } from "../../src/core/fund_overlap.ts";
import type { HeldInstrument } from "../../src/core/held_instrument.ts";
import { identifier, instrumentEvidence, provenance as provenanceOf } from "../../src/core/instrument_evidence.ts";
import type { AssetType } from "../../src/core/instrument_kind.ts";
import { resolve } from "../../src/core/instrument_resolver.ts";
import { calculate } from "../../src/core/look_through_engine.ts";
import { identifierKey, instrumentKey } from "../../src/core/look_through_result.ts";
import { money } from "../../src/core/money.ts";
import { type Position, SecuritiesValuation } from "../../src/core/securities_valuation.ts";
import { assertDec } from "../support/decimal.ts";

const BENCHMARK = "XX0000000002";
const WORLD = "XX0000000010";
const EMERGING = "XX0000000028";
const SMALL = "XX0000000036";
const SHARE = "XX0000000044";

const fund = (uuid: string, isin: string): Candidate => ({ uuid, name: "Fund " + uuid, isin, fund: true });
const share = (uuid: string, isin: string): Candidate => ({ uuid, name: "Share " + uuid, isin, fund: false });

function overlaps(...pairs: string[]): Map<string, Dec> {
  const map = new Map<string, Dec>();
  for (let i = 0; i < pairs.length; i += 2) map.set(pairs[i], new Dec(pairs[i + 1]));
  return map;
}

Deno.test("BetSplitTest.testBroadFundIsCore", () => {
  // spec "Broad fund": 85% shared with the benchmark's composition
  const split = betSplit([fund("w", WORLD)], BetSettings.NONE, BENCHMARK, overlaps(WORLD, "0.85"));
  const a = split.byUuid.get("w")!;
  assertEquals(a.side, "CORE");
  assertEquals(a.key, CORE_KEY);
  assert(a.overlap!.eq("0.85"));
  assertFalse(split.benchmarkMissing);
});

Deno.test("BetSplitTest.testRegionFundIsABet", () => {
  // spec "Region fund": 11% shared
  const a = betSplit([fund("e", EMERGING)], BetSettings.NONE, BENCHMARK, overlaps(EMERGING, "0.11")).byUuid.get("e")!;
  assertEquals(a.side, "BET");
  assertEquals(a.label, "Fund e");
  assert(a.overlap!.eq("0.11"));
  assertFalse(a.uncompared);
});

Deno.test("BetSplitTest.testHalfSharedIsCore", () => {
  // "at least 50%": the limit itself is core, just below it is a bet
  const split = betSplit(
    [fund("a", WORLD), fund("b", EMERGING)],
    BetSettings.NONE,
    BENCHMARK,
    overlaps(WORLD, "0.5", EMERGING, "0.4999"),
  );
  assertEquals(split.byUuid.get("a")!.side, "CORE");
  assertEquals(split.byUuid.get("b")!.side, "BET");
});

Deno.test("BetSplitTest.testSingleShareIsABet", () => {
  // spec "Single share"
  const split = betSplit([share("s", SHARE)], BetSettings.NONE, BENCHMARK, overlaps());
  assertEquals(split.byUuid.get("s")!.side, "BET");
  assertFalse(split.byUuid.get("s")!.uncompared);
  assertEquals(uncomparedCount(split), 0);
});

Deno.test("BetSplitTest.testFundWithoutCompositionIsABetAndCounted", () => {
  // spec "No composition": the fund is a bet and one fund could not be compared
  const split = betSplit([fund("w", WORLD), fund("x", SMALL)], BetSettings.NONE, BENCHMARK, overlaps(WORLD, "0.9"));
  assertEquals(split.byUuid.get("x")!.side, "BET");
  assert(split.byUuid.get("x")!.uncompared);
  assertEquals(uncomparedCount(split), 1);
  assertFalse(split.benchmarkMissing);
});

Deno.test("BetSplitTest.testNoBenchmarkCompositionMakesEveryFundABet", () => {
  // spec "Composition request fails": every fund is a bet, the benchmark's holdings were not available
  const split = betSplit([fund("w", WORLD), share("s", SHARE)], BetSettings.NONE, BENCHMARK, null);
  assertEquals(split.byUuid.get("w")!.side, "BET");
  assert(split.byUuid.get("w")!.uncompared);
  assert(split.benchmarkMissing);
});

Deno.test("BetSplitTest.testBenchmarkFundItselfIsCore", () => {
  const split = betSplit([fund("b", BENCHMARK)], BetSettings.NONE, BENCHMARK, null);
  assertEquals(split.byUuid.get("b")!.side, "CORE");
});

Deno.test("BetSplitTest.testNamedCoreReplacesTheMeasure", () => {
  // spec "Core named": only the named fund is core, the second broad fund is a bet, no composition is used
  const settings = new BetSettings([WORLD], new Map());
  const split = betSplit([fund("a", WORLD), fund("b", BENCHMARK)], settings, "YY0000000000", null);
  assertEquals(split.byUuid.get("a")!.side, "CORE");
  assertEquals(split.byUuid.get("b")!.side, "BET");
  assertFalse(split.byUuid.get("b")!.uncompared);
  assertFalse(split.benchmarkMissing);
  assert(split.coreNamed);
});

Deno.test("BetSplitTest.testNamedCoreIgnoresAnIsinNoInstrumentCarries", () => {
  const settings = new BetSettings([WORLD, SMALL], new Map());
  const split = betSplit([fund("a", WORLD)], settings, null, null);
  assertEquals(split.byUuid.size, 1);
  assertEquals(split.byUuid.get("a")!.side, "CORE");
});

Deno.test("BetSplitTest.testTwoFundsInOneBet", () => {
  // spec "Two funds in one bet": one row for the group, even when a fund's composition would make it core
  const settings = new BetSettings(null, new Map([["Emerging markets", [EMERGING, WORLD]]]));
  const split = betSplit(
    [fund("e", EMERGING), fund("w", WORLD), fund("o", SMALL)],
    settings,
    BENCHMARK,
    overlaps(EMERGING, "0.1", WORLD, "0.9", SMALL, "0.1"),
  );
  assertEquals(split.byUuid.get("e")!.key, "g:Emerging markets");
  assertEquals(split.byUuid.get("w")!.key, split.byUuid.get("e")!.key);
  assertEquals(split.byUuid.get("w")!.side, "BET");
  assertEquals(split.byUuid.get("w")!.label, "Emerging markets");
  assertEquals(split.byUuid.get("o")!.key, "i:o");
});

Deno.test("BetSplitTest.testInstrumentWithoutIsinIsABet", () => {
  const split = betSplit(
    [{ uuid: "n", name: "No isin", isin: null, fund: false }],
    BetSettings.NONE,
    BENCHMARK,
    overlaps(),
  );
  assertEquals(split.byUuid.get("n")!.side, "BET");
  // a fund without an ISIN has no composition to compare
  const f = betSplit([{ uuid: "f", name: "No isin", isin: null, fund: true }], BetSettings.NONE, BENCHMARK, overlaps());
  assert(f.byUuid.get("f")!.uncompared);
});

Deno.test("bet settings: the group of an ISIN and the fingerprint", () => {
  const settings = new BetSettings([SMALL, WORLD], new Map([["Asia", [EMERGING, SHARE]], ["Tech", [SHARE]]]));
  assertEquals(settings.groupOf(SHARE), "Asia");
  assertEquals(settings.groupOf(WORLD), null);
  assertEquals(
    settings.fingerprintPart(),
    `core=${WORLD},${SMALL},;bets=Asia=${EMERGING}+${SHARE}+;Tech=${SHARE}+;`,
  );
  assertEquals(BetSettings.NONE.fingerprintPart(), "core=;bets=");
});

Deno.test("bet split overlaps: the shared weight of each fund with the benchmark fund by ISIN", async () => {
  const source = providerAccount("synthetic", "test");
  const provenance = provenanceOf(source, "record", "2026-02-01T12:00:00Z");
  const resolutions = new Map();
  const owned = new Map();
  const compositions = new Map();
  const positions: Position[] = [];
  const instrument = async (id: string, type: AssetType, company: string | null): Promise<CompositionInstrument> => {
    const found: CompositionInstrument = { label: "Synthetic " + id, identifiers: { "synthetic:instrument": id } };
    const evidence = instrumentEvidence(
      found.identifiers,
      { value: identifier("synthetic:instrument", id), provenance },
      { value: type, provenance },
      company == null ? null : { value: identifier("synthetic:company", company), provenance },
    );
    resolutions.set(instrumentKey(found), await resolve(found, [evidence], () => Promise.resolve([]), () => false));
    return found;
  };
  const hold = (uuid: string, isin: string | null, fund: CompositionInstrument, amount: number): HeldInstrument => {
    const security: HeldInstrument = {
      uuid,
      name: uuid,
      currencyCode: "EUR",
      identifiers: isin == null ? {} : { ISIN: isin },
    };
    positions.push({ security, shares: new Dec(1), value: money("EUR", amount) });
    owned.set(uuid, resolutions.get(instrumentKey(fund)));
    return security;
  };
  const compose = (fund: CompositionInstrument, ...rows: [CompositionInstrument, string][]) =>
    compositions.set(identifierKey(resolutions.get(instrumentKey(fund)).instrument), {
      provenance: {
        source,
        fund,
        retrievedAt: provenance.retrievedAt,
        providerRefreshedAt: null,
        holdingsEffectiveDate: null,
      },
      denominator: "TOTAL_FUND_NAV",
      exposureBasis: "PHYSICAL_HOLDINGS",
      completeness: "UNKNOWN",
      constituents: rows.map(([row, weight]) => ({ instrument: row, weight })),
    });
  const x = await instrument("x", "EQUITY", "company-x");
  const y = await instrument("y", "EQUITY", "company-y");
  const bench = await instrument("bench", "FUND", null);
  const world = await instrument("world", "FUND", null);
  const same = await instrument("same", "FUND", null);
  const empty = await instrument("empty", "FUND", null);
  const noIsin = await instrument("no-isin", "FUND", null);
  hold("bench", BENCHMARK, bench, 40000);
  hold("world", WORLD, world, 30000);
  hold("same", WORLD, same, 20000);
  hold("empty", EMERGING, empty, 10000);
  hold("no-isin", null, noIsin, 5000);
  compose(bench, [x, "0.5"], [y, "0.5"]);
  compose(world, [x, "0.4"], [y, "0.1"]);
  compose(same, [x, "0.1"]);
  compose(empty, [await instrument("cash", "CASH", null), "1"]);
  compose(noIsin, [x, "0.5"]);
  const total = positions.reduce((sum, position) => sum + position.value.amount, 0);
  const overlap = FundOverlap.of(
    calculate(
      new SecuritiesValuation("2026-01-31", positions, [], money("EUR", total)),
      owned,
      resolutions,
      compositions,
    ),
  );

  const found = overlapsWith(overlap, "bench")!;
  assertEquals([...found.keys()], [WORLD]);
  // the larger of the two funds with the same ISIN; the fund without companies and the one without ISIN are left out
  assertDec(found.get(WORLD), "0.5");
  assertEquals(overlapsWith(overlap, "not-held"), null);
});
