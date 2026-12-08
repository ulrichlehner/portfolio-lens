// Port of DataQualityTest: synthetic-only tests of the data quality warning.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { dataQualityOf } from "../../src/page/data_quality.ts";
import { format } from "../../src/page/message_format.ts";
import * as Texts from "../../src/page/texts.ts";
import { failed, PageFixture, rejected, withData } from "../support/page_fixture.ts";

Deno.test("DataQualityTest.testNothingToReportWithoutProblems", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic company holding", "EQUITY", "SYNTH-CO", 1, 100);

  const quality = dataQualityOf([], f.model(f.result()));

  assertFalse(quality.attention);
  assertEquals(quality.problemText, null);
});

Deno.test("DataQualityTest.testFailedLookupRaisesAttention", async () => {
  const f = new PageFixture();
  const fund = await f.hold("fund", "Synthetic fund", "FUND", null, 1, 100);
  f.composition("fund", [f.row(await f.instrument("co", "EQUITY", "SYNTH-CO"), "1")]);

  const quality = dataQualityOf([failed(fund)], f.model(f.result()));

  assert(quality.attention);
  assertEquals(quality.problemText, "Lookup failed for 1 fund");
});

Deno.test("DataQualityTest.testRejectedCompositionRaisesAttention", async () => {
  const f = new PageFixture();
  const fund = await f.hold("fund", "Synthetic fund", "FUND", null, 1, 100);
  f.composition("fund", [f.row(await f.instrument("co", "EQUITY", "SYNTH-CO"), "1")]);

  const quality = dataQualityOf([rejected(fund)], f.model(f.result()));

  assert(quality.attention);
  assertEquals(quality.problemText, "Composition rejected for 1 fund");
});

Deno.test("DataQualityTest.testFundWithoutCompositionRaisesAttention", async () => {
  const f = new PageFixture();
  await f.hold("fund", "Synthetic fund", "FUND", null, 1, 100);

  // no rows: funds that are not looked up count as well
  const quality = dataQualityOf([], f.model(f.result()));

  assert(quality.attention);
  assertEquals(quality.problemText, "1 fund without composition");
});

Deno.test("DataQualityTest.testSecurityWithoutValuationRaisesAttention", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic company holding", "EQUITY", "SYNTH-CO", 1, 100);
  await f.holdWithoutPrice("unpriced", "Synthetic unpriced holding", "EQUITY", "SYNTH-UP", 1);

  const quality = dataQualityOf([], f.model(f.result()));

  assert(quality.attention);
  assertEquals(quality.problemText, Texts.LensQualityNoValuation);
});

Deno.test("DataQualityTest.testSmallUnresolvedValueIsANote", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic company holding", "EQUITY", "SYNTH-CO", 1, 99.5);
  // a direct holding without classification stays unresolved
  await f.hold("unknown", "Synthetic unknown holding", null, null, 1, 0.5);

  const quality = dataQualityOf([], f.model(f.result()));

  // below 1% of the securities value: named, without the warning marker
  assertFalse(quality.attention);
  assertEquals(quality.problemText, format(Texts.LensQualityUnresolved, "0.50%"));
});

Deno.test("DataQualityTest.testUnresolvedValueRaisesAttention", async () => {
  const f = new PageFixture();
  await f.hold("company", "Synthetic company holding", "EQUITY", "SYNTH-CO", 1, 98);
  await f.hold("unknown", "Synthetic unknown holding", null, null, 1, 2);

  const quality = dataQualityOf([], f.model(f.result()));

  assert(quality.attention);
  assertEquals(quality.problemText, format(Texts.LensQualityUnresolved, "2.00%"));
});

Deno.test("DataQualityTest.testFirstProblemWinsInTheDocumentedOrder", async () => {
  const f = new PageFixture();
  const fund = await f.hold("fund", "Synthetic fund", "FUND", null, 1, 100);
  await f.holdWithoutPrice("unpriced", "Synthetic unpriced holding", "EQUITY", "SYNTH-UP", 1);

  const model = f.model(f.result());

  // a failed lookup, a fund without composition and a missing valuation: the lookup comes first
  assertEquals(dataQualityOf([failed(fund)], model).problemText, "Lookup failed for 1 fund");
  // without a row, the fund without composition comes before the missing valuation
  assertEquals(dataQualityOf([], model).problemText, "1 fund without composition");
});

Deno.test("DataQualityTest.testUnvalidatedWeightsAloneDoNotRaiseAttention", async () => {
  const f = new PageFixture();
  const fund = await f.hold("fund", "Synthetic fund", "FUND", null, 1, 100);
  f.unverifiedComposition("fund", [f.row(await f.instrument("co", "EQUITY", "SYNTH-CO"), "1")]);

  const model = f.model(f.result());
  const quality = dataQualityOf([withData(fund)], model);

  assert(model.unverifiedNotice != null);
  assertFalse(quality.attention);
  assertEquals(quality.problemText, null);
});
