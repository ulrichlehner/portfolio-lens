// Port of RestValuationAdapterTest: valuation from the PP holdings report (design D3).
import { assert, assertEquals, assertFalse } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import { asCompositionInstrument } from "../../src/core/held_instrument.ts";
import { money } from "../../src/core/money.ts";
import { fetchGet } from "../../src/http/http_get.ts";
import { PpClient } from "../../src/source/pp_client.ts";
import type { Holding } from "../../src/source/pp_model.ts";
import { providerIdentifiers, type Scope, TICKER, value, WKN } from "../../src/source/rest_valuation_adapter.ts";
import { FakePpServer } from "../support/fake_pp_server.ts";

const DATE = "2026-07-20";

async function fixture(holdings: string, instruments: string): Promise<Scope> {
  await using server = new FakePpServer("t").serve("/v1/files/main/holdings", holdings)
    .serve("/v1/files/main/instruments", instruments);
  const client = new PpClient(server.baseUrl(), "t", fetchGet("t"));
  return value(await client.holdings("main", null), await client.instruments("main"));
}

function holding(
  uuid: string,
  shares: string,
  price: string | null,
  priceCurrency: string,
  worth: string,
  local: string | null,
): Holding {
  return {
    type: "instrument",
    uuid,
    name: `Synthetic ${uuid}`,
    shares: new Dec(shares),
    price: price == null ? null : { value: new Dec(price), currency: priceCurrency, date: DATE },
    valuation: { value: new Dec(worth), currency: "EUR" },
    weight: new Dec(0),
    localValuation: local == null ? null : { value: new Dec(local), currency: priceCurrency },
  };
}

const valueOf = (...items: Holding[]) =>
  value({ date: DATE, reportingCurrency: "EUR", totalAssets: { value: new Dec(1), currency: "EUR" }, items }, []);

Deno.test("RestValuationAdapterTest.testCashAndUnknownTypesAreOutsideTheDenominator", async () => {
  const scope = await fixture("pp/holdings.json", "pp/instruments.json");
  const valuation = scope.valuation;
  assertEquals(valuation.positions.length, 5);
  assertEquals(valuation.valuedSubset, money("EUR", 2284000));
  assertEquals(valuation.denominator(), money("EUR", 2284000));
  assertEquals(scope.accountCash, money("EUR", 50050));
  assertEquals(scope.unsupportedHoldingTypes, ["crypto-wallet"]);
  assert(valuation.isEntireSelectionSupported());
});

Deno.test("RestValuationAdapterTest.testConvertedHoldingEntersWithReportingCurrencyValue", async () => {
  const scope = await fixture("pp/holdings.json", "pp/instruments.json");
  const us = scope.valuation.positions.find((p) => p.security.uuid.endsWith("02"))!;
  assertEquals(us.value, money("EUR", 184000));
  assertEquals(us.security.identifiers, { ISIN: "US0378331005", [WKN]: "865985", [TICKER]: "AAPL" });
  assertEquals(asCompositionInstrument(us.security).identifiers, { ISIN: "US0378331005" });
});

Deno.test("RestValuationAdapterTest.testEdgeCasesBecomeDiagnostics", async () => {
  const scope = await fixture("pp/holdings-edge.json", "pp/instruments-edge.json");
  const reasons = Object.fromEntries(scope.valuation.diagnostics.map((d) => [d.security.name, d.reason]));
  assertEquals(reasons, {
    "Synthetic Short": "UNSUPPORTED_NEGATIVE_POSITION",
    "Synthetic Without Price": "MISSING_VALUATION",
    "Synthetic One To One": "MISSING_CONVERSION",
    "Synthetic Without Local": "MISSING_CONVERSION",
    "Synthetic Zero Price": "MISSING_VALUATION",
  });
  assertEquals(scope.valuation.positions.length, 1);
  assertEquals(scope.valuation.positions[0].value, money("EUR", 100000));
  // whole-portfolio percentages are withheld
  assertFalse(scope.valuation.isValuationComplete());
  assertEquals(scope.valuation.denominator(), null);
});

Deno.test("RestValuationAdapterTest.testSilentOneToOneConversionIsMissingConversion", () => {
  const scope = valueOf(holding("a", "10", "110.5", "USD", "1105", "1105.00"));
  assertEquals(scope.valuation.diagnostics[0].reason, "MISSING_CONVERSION");
});

Deno.test("RestValuationAdapterTest.testShortIsExcludedWithoutReducingPositiveDenominator", () => {
  const scope = valueOf(
    holding("long", "10", "100", "EUR", "1000", null),
    holding("short", "-3", "100", "EUR", "-300", null),
  );
  assertEquals(scope.valuation.denominator(), money("EUR", 100000));
  assertFalse(scope.valuation.isEntireSelectionSupported());
  assert(scope.valuation.isValuationComplete());
});

Deno.test("RestValuationAdapterTest.testEmptySelectionHasNoPercentageDenominator", async () => {
  const scope = await fixture("pp/holdings-empty.json", "pp/instruments.json");
  assertEquals(scope.valuation.positions.length, 0);
  assertEquals(scope.valuation.denominator(), null);
});

Deno.test("RestValuationAdapterTest.testAmountsRoundHalfEvenToHundredths", () => {
  const scope = valueOf(
    holding("a", "3", "33.3333", "EUR", "100.005", null),
    holding("b", "1", "0.001", "EUR", "0.004", null),
  );
  assertEquals(scope.valuation.positions[0].value, money("EUR", 10000));
  // worth less than one hundredth: a valuation gap
  assertEquals(scope.valuation.diagnostics[0].reason, "MISSING_VALUATION");
});

Deno.test("RestValuationAdapterTest.testInstrumentWithoutMasterDataKeepsHoldingName", () => {
  const scope = value({
    date: DATE,
    reportingCurrency: "EUR",
    totalAssets: { value: new Dec(1), currency: "EUR" },
    items: [holding("x", "1", "10", "EUR", "10", null)],
  }, [{ uuid: "other", name: "Other", currencyCode: "EUR", isin: null, wkn: null, tickerSymbol: null }]);
  assertEquals(scope.instruments[0].name, "Synthetic x");
  assertEquals(scope.instruments[0].identifiers, {});
});

Deno.test("a valuation outside the reporting currency is a missing conversion", () => {
  const other = { ...holding("c", "1", "10", "EUR", "10", null), valuation: { value: new Dec(10), currency: "USD" } };
  assertEquals(valueOf(other).valuation.diagnostics[0].reason, "MISSING_CONVERSION");
});

Deno.test("providers receive the ISIN only", () => {
  const instrument = { uuid: "u", name: "n", currencyCode: null, identifiers: { ISIN: "IE00B4L5Y983", [WKN]: "1" } };
  assertEquals(providerIdentifiers(instrument), { ISIN: "IE00B4L5Y983" });
  assertEquals(providerIdentifiers({ ...instrument, identifiers: { [TICKER]: "X" } }), {});
});
