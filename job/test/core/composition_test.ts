// The composition records, the fund evidence from a holdings list and the rounding excess spread over several rows.
import { assert, assertEquals, assertThrows } from "@std/assert";
import { compositionResult, type FundComposition, providerAccount } from "../../src/core/composition.ts";
import { isUsable, validate } from "../../src/core/composition_validator.ts";
import { Dec } from "../../src/core/decimal.ts";
import {
  fundFromComposition,
  type InstrumentResolution,
  withLookupStatus,
} from "../../src/core/instrument_evidence.ts";

const account = providerAccount("synthetic", "test");

function fund(identifiers: Record<string, string>, weights: string[] = []): FundComposition {
  return {
    provenance: {
      source: account,
      fund: { label: "Synthetic fund", identifiers },
      retrievedAt: "2026-01-02T12:00:00Z",
      providerRefreshedAt: null,
      holdingsEffectiveDate: null,
    },
    denominator: "TOTAL_FUND_NAV",
    exposureBasis: "PHYSICAL_HOLDINGS",
    completeness: "UNKNOWN",
    constituents: weights.map((weight, i) => ({
      instrument: { label: "Row", identifiers: { test: String(i) } },
      weight,
    })),
  };
}

Deno.test("composition: a provider account and a result check their parts", () => {
  assertThrows(() => providerAccount(" ", "test"), RangeError);
  assertThrows(() => providerAccount("synthetic", ""), RangeError);
  assertEquals(compositionResult("RECEIVED", fund({ ISIN: "XX0000000010" })).status, "RECEIVED");
  assertEquals(compositionResult("RATE_LIMITED", null, "2026-01-02T13:00:00Z").retryAfter, "2026-01-02T13:00:00Z");
  assertThrows(() => compositionResult("RECEIVED", null), RangeError);
  assertThrows(() => compositionResult("FAILED", fund({ ISIN: "XX0000000010" })), RangeError);
  assertThrows(() => compositionResult("FAILED", null, "2026-01-02T13:00:00Z"), RangeError);
});

Deno.test("composition: a holdings list classifies its fund, by ISIN first, else the first identifier by name", () => {
  const byIsin = fundFromComposition(fund({ WKN: "A0000X", ISIN: "XX0000000010" }));
  assertEquals(byIsin.identity.value, { namespace: "ISIN", value: "XX0000000010" });
  assertEquals(byIsin.classification!.value, "FUND");
  assertEquals(byIsin.classification!.provenance.reference, "etf/holdings");
  assertEquals(byIsin.company, null);
  assertEquals(fundFromComposition(fund({ zeta: "z", alpha: "a" })).identity.value, { namespace: "alpha", value: "a" });
  assertThrows(() => fundFromComposition(fund({})), RangeError);
});

Deno.test("composition: a rounding excess goes to the largest row, wherever it stands", () => {
  const result = validate(fund({ ISIN: "XX0000000010" }, ["0.2", "0.5000005", "0.3"]));
  assert(isUsable(result));
  assert(result.rows.reduce((s, r) => s.plus(r.weight), new Dec(0)).eq(1));
  assert(result.shortfall!.isZero());
  assert(result.rows[1].weight.gt(result.rows[0].weight));
});

Deno.test("composition: a resolution keeps all but its lookup status", () => {
  const r: InstrumentResolution = {
    source: { label: "x", identifiers: {} },
    state: "UNRESOLVED",
    reason: "MISSING_IDENTIFIERS",
    instrument: null,
    classification: null,
    company: null,
    evidence: [],
    lookupStatus: "NOT_NEEDED",
  };
  assertEquals(withLookupStatus(r, "BACKOFF"), { ...r, lookupStatus: "BACKOFF" });
});
