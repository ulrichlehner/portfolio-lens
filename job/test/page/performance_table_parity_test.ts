// Port of PerformanceTableParityTest: the page script builds the instrument tables of the periods other than the default
// from data (change more-periods, design D2, D3). On one table with every kind of cell it must write exactly the markup
// the server writes. The Java test runs the script in Node.js; here `new Function` runs the same script text in Deno.
import { assert, assertEquals, assertFalse } from "@std/assert";
import { compact } from "../../src/data/page_data_writer.ts";
import { markTerms } from "../../src/page/guide_marks.ts";
import { signed, signedFigure } from "../../src/page/performance_format.ts";
import {
  cell,
  col,
  noneCell,
  row,
  signedCol,
  table,
  tableData,
  tableHtml,
  textCell,
  withBar,
} from "../../src/page/performance_section.ts";
import type { Table } from "../../src/page/performance_section.ts";
import { LAYOUT } from "../../src/page/script.ts";

function fixture(): Table {
  const chips = [{ label: "Behind benchmark", anchor: "sig-a" }, { label: "Lot at loss", anchor: "sig-b" }];
  const cols = [
    col("Instrument", "NAME", true),
    signedCol("Return", "PERCENT", true),
    col("Contribution", "BAR_AMOUNT", true),
    col("Volatility", "PERCENT", false),
  ];
  const held = [
    row("", [
      cell('Synthetic "A" & <B>', "Synthetic A", ["short holding"], chips),
      cell("+1.00%", "0.01", []),
      withBar(cell("+10.00", "10", []), "--z:50%;--a:50%;--b:60%;--bc:var(--c-pos)"),
      noneCell(),
    ], "Currency part: 0.00\nDividends: 1.00"),
    row("", [
      cell("Synthetic O'Neil\u0001", "Synthetic O", [], []),
      cell("−2.00%", "-0.02", ["partial"]),
      cell("−10.00", "-10", []),
      textCell("12%"),
    ], null),
    row("cost", [
      textCell("Synthetic fees"),
      cell("−0.50%", "-0.005", []),
      noneCell(),
      noneCell(),
    ], null),
  ];
  const sold = [row("", [
    cell("Synthetic Sold", "Synthetic Sold", ["sold 2026-03-12"], []),
    noneCell(),
    cell("+1.00", "1", []),
    noneCell(),
  ], "Costs: −1.00")];
  const fixed = [row("total", [textCell("Total"), noneCell(), cell("+1.00", "1", []), noneCell()])];
  return table("instruments", "Instruments", "A hint", "Amounts in EUR", "", cols, held, fixed, 2, "desc", true, sold);
}

Deno.test("PerformanceTableParityTest.testScriptWritesTheServersTable", () => {
  const t = fixture();
  const server: string[] = [];
  tableHtml(server, t, "YEAR_TO_DATE-", "");
  const data = compact(tableData(t, "YEAR_TO_DATE-"));
  const body = `${LAYOUT}
return Lens.perfTable(JSON.parse(data));`;
  const output = new Function("data", body)(data) as string;
  // the script builds the head the server marked for the guide (change add-page-guide)
  assertEquals(output, markTerms(server.join("")));
});

Deno.test("PerformanceTableParityTest.testMeaningMarkers", () => {
  // guide "Meaning markers": signed columns get the colour of their sign, others and cost rows stay plain
  const out: string[] = [];
  tableHtml(out, fixture(), "YEAR_TO_DATE-", "");
  const html = out.join("");
  assert(html.includes('<span class="up">+1.00%</span>'), html);
  assert(html.includes('<span class="down">−2.00%</span>'), html);
  // the contribution column is not signed in this table, the volatility never
  assertFalse(html.includes('<span class="up">+10.00'));
  assertFalse(html.includes('<span class="up">12%'));
  assertEquals(signed("0.00%"), "0.00%");
  // a cost row keeps its figure plain
  assert(html.includes('data-v="-0.005">−0.50%</td>'), html);
  assertEquals(signedFigure("EUR +1.00"), '<span class="up">EUR +1.00</span>');
});
