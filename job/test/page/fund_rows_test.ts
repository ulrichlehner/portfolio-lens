// Port of FundRowsTest: synthetic-only tests of the fund table rows.
import { assert, assertEquals } from "@std/assert";
import { funds, unclassified } from "../../src/page/fund_rows.ts";
import { checking, PageFixture, withData, withoutComposition } from "../support/page_fixture.ts";

Deno.test("FundRowsTest.testFundsAreSortedByValueWithShareAndCompanies", async () => {
  const fixture = new PageFixture();
  await fixture.hold("company", "Synthetic direct company", "EQUITY", "SYNTH-CO", 1, 100);
  const small = await fixture.hold("small", "Synthetic small fund", "FUND", null, 1, 40);
  const large = await fixture.hold("large", "Synthetic large fund", "FUND", null, 1, 60);
  const first = await fixture.instrument("first", "EQUITY", "SYNTH-A");
  const second = await fixture.instrument("second", "EQUITY", "SYNTH-B");
  fixture.composition("large", [fixture.row(first, "0.5"), fixture.row(second, "0.5")]);
  fixture.composition("small", [fixture.row(first, "1")]);

  const result = fixture.result();
  const model = fixture.model(result);
  const rows = funds(result, model, [withData(small), withData(large)]);

  assertEquals(rows.length, 2);
  assertEquals(rows[0].status.fundLabel, "Synthetic large fund");
  assertEquals(rows[0].valueText, "60.00");
  assertEquals(rows[0].shareText, "30.00%");
  assertEquals(rows[0].companiesText, "2");
  assertEquals(rows[1].status.fundLabel, "Synthetic small fund");
  assertEquals(rows[1].valueText, "40.00");
  assertEquals(rows[1].shareText, "20.00%");
  assertEquals(rows[1].companiesText, "1");
  assertEquals(rows[0].lookedThroughText, "100.00%");
});

Deno.test("FundRowsTest.testFundWithoutCompositionShowsDashes", async () => {
  const fixture = new PageFixture();
  await fixture.hold("company", "Synthetic direct company", "EQUITY", "SYNTH-CO", 1, 100);
  const fund = await fixture.hold("fund", "Synthetic fund", "FUND", null, 1, 100);

  const result = fixture.result();
  const rows = funds(result, fixture.model(result), [withoutComposition(fund)]);

  assertEquals(rows.length, 1);
  assertEquals(rows[0].shareText, "50.00%");
  assertEquals(rows[0].companiesText, "–");
  assertEquals(rows[0].lookedThroughText, "–");
});

Deno.test("FundRowsTest.testSecurityOfUnknownClassificationIsNotAFund", async () => {
  const fixture = new PageFixture();
  const fund = await fixture.hold("fund", "Synthetic fund", "FUND", null, 1, 100);
  const unknown = await fixture.hold("unknown", "Synthetic unknown holding", null, null, 1, 10);
  fixture.composition("fund", [fixture.row(await fixture.instrument("co", "EQUITY", "SYNTH-CO"), "1")]);
  const rows = [withData(fund), checking(unknown)];

  const result = fixture.result();
  const fundRows = funds(result, fixture.model(result), rows);
  const other = unclassified(result, rows);

  assertEquals(fundRows.length, 1);
  assertEquals(fundRows[0].status.fundLabel, "Synthetic fund");
  assertEquals(other.length, 1);
  assertEquals(other[0].fundLabel, "Synthetic unknown holding");
  assert(fundRows.every((row) => row.status.fundLabel !== "Synthetic unknown holding"));
});
