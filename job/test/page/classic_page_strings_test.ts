// The string table of the classic page's embedded data (`s`, referenced by index from `c` and `g`) in the order Java's
// PageWriter builds it: per company in rank order its detail first, then the source texts of its contributions, then the
// member details of the groups. A real portfolio with a company listed twice (merged share classes) showed two pairs
// of entries swapped, because the port registered the sources before the detail.
import { assert, assertEquals } from "@std/assert";
import { FundOverlap } from "../../src/core/fund_overlap.ts";
import { identifierKey } from "../../src/core/look_through_result.ts";
import { render } from "../../src/page/page_writer.ts";
import { company, richPageInput } from "../support/page_input_fixture.ts";

// deno-lint-ignore no-explicit-any
type Json = any;

function data(page: string): Json {
  const start = page.indexOf(">", page.lastIndexOf('<script type="application/json" id="lens-data"')) + 1;
  return JSON.parse(page.substring(start, page.indexOf("</script>", start)));
}

/** The strings in the order of their first use, walked as Java's PageWriter.json uses them. */
function javaOrder(json: Json): string[] {
  const order: string[] = [];
  const use = (index: number) => {
    if (index >= 0 && !order.includes(json.s[index])) order.push(json.s[index]);
  };
  for (const row of json.c) {
    use(row[4]);
    for (const contribution of row[5]) use(contribution[0]);
  }
  for (const grouping of Object.keys(json.g)) {
    for (const members of json.g[grouping]) for (const member of members) use(member[2]);
  }
  return order;
}

Deno.test("the classic page's string table takes a company's detail before its sources, as Java does", async () => {
  // the strategy of the rich input is for the page data only: its drags do not render
  const rich = await richPageInput({ strategy: null });
  // the register links both companies to one legal entity: one company with two listings, which has a detail
  const result = rich.result.merged(
    new Map([[identifierKey(company("CO-A")), "SYNTHETIC-LEI"], [identifierKey(company("CO-B")), "SYNTHETIC-LEI"]]),
  );
  const json = data(render({ ...rich, result, overlap: FundOverlap.of(result) }));
  assert(json.c.some((row: Json) => row[4] >= 0), "a company with a detail");
  assertEquals(json.s, javaOrder(json));
});
