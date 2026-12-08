// The vectors are fixed test data: the Java code wrote them and is gone (it was removed from the repository), so they
// are not regenerated. A change of the port that changes the output must change the port back, not the vectors.
// Port of NextPageTest and the number and key text of PageData, which the golden files of the Java tests pin down. The
// vectors in java_text_vectors.json were written by the Java code (Double.toString, the BigDecimal adapter of PageData,
// movePointLeft, BigDecimal.valueOf and String.valueOf of a row key). The tests of PageDataTest that build a page through
// LensRun (the fake portfolio and the provider servers) are ported with LensRun, in part 5c.
import { assert, assertEquals, assertFalse, assertStringIncludes, assertThrows } from "@std/assert";
import { join } from "node:path";
import { IoError } from "../../src/http/io_error.ts";
import { Dec } from "../../src/core/decimal.ts";
import { rowKeyOf, type RowPart } from "../../src/page/look_through_view_presenter.ts";
import { toOut } from "../../src/job/gson.ts";
import { parseStrict } from "../../src/provider/provider_json.ts";
import {
  decText,
  doubleText,
  FILE,
  json,
  keyText,
  MAIN_PAGE,
  major,
  nextPage,
  PREVIEW_PAGE,
  scaledOfText,
  sorted,
  write,
} from "../../src/data/page_data_writer.ts";
import { assertGoldenData, goldenText, prettyWithNulls, readGolden } from "../support/golden.ts";
import { richPageInput } from "../support/page_input_fixture.ts";
import { exists, TempFolder } from "../support/temp_folder.ts";

const SLOT = '<script type="application/json" id="lens-data"></script>';

Deno.test("NextPageTest.testDataGoesIntoTheSlot", () => {
  const page = nextPage("<p>a</p>" + SLOT + "<p>b</p>", '{"x":1}\n');
  assertEquals(page, '<p>a</p><script type="application/json" id="lens-data">{"x":1}</script><p>b</p>');
});

/** A name such as "</script>" must not end the script element early. */
Deno.test("NextPageTest.testClosingTagIsEscaped", () => {
  const page = nextPage(SLOT, '{"name":"a</script><b>"}');
  assertEquals(page, '<script type="application/json" id="lens-data">{"name":"a<\\/script><b>"}</script>');
});

Deno.test("NextPageTest.testTemplateWithoutSlot", () => {
  assertThrows(() => nextPage("<p>no slot</p>", "{}"), IoError);
});

interface Vectors {
  readonly doubles: { bits: string; text: string }[];
  readonly decimals: { input: string; adapter: string; major0: string; major2: string; major3: string }[];
  readonly cents: { cents: number; major0: string; major2: string; major3: string }[];
  readonly keys: string[];
}

const VECTORS: Vectors = JSON.parse(Deno.readTextFileSync(new URL("./java_text_vectors.json", import.meta.url)));

Deno.test("double text is Double.toString", () => {
  assert(VECTORS.doubles.length > 10);
  for (const { bits, text } of VECTORS.doubles) {
    const view = new DataView(new ArrayBuffer(8));
    view.setBigUint64(0, BigInt("0x" + bits));
    const value = view.getFloat64(0);
    if (Number.isFinite(value)) assertEquals(doubleText(value), text, bits);
  }
});

Deno.test("double text refuses what JSON forbids", () => {
  assertThrows(() => doubleText(Number.NaN), RangeError);
  assertThrows(() => doubleText(Number.POSITIVE_INFINITY), RangeError);
});

Deno.test("decimal text is the text of the BigDecimal adapter", () => {
  assert(VECTORS.decimals.length > 10);
  for (const { input, adapter } of VECTORS.decimals) assertEquals(decText(new Dec(input)), adapter, input);
});

Deno.test("amount in major units keeps the scale of movePointLeft", () => {
  for (const { adapter, major0, major2, major3 } of VECTORS.decimals) {
    const minor = scaledOfText(adapter);
    assertEquals(major(minor, "JPY").text, major0, adapter);
    assertEquals(major(minor, "EUR").text, major2, adapter);
    assertEquals(major(minor, "KWD").text, major3, adapter);
  }
  for (const { cents, major0, major2, major3 } of VECTORS.cents) {
    const minor = { unscaled: BigInt(cents), scale: 0 };
    assertEquals(major(minor, "JPY").text, major0, String(cents));
    assertEquals(major(minor, "EUR").text, major2, String(cents));
    assertEquals(major(minor, "KWD").text, major3, String(cents));
  }
});

Deno.test("row key text is String.valueOf of its parts", () => {
  const parts: readonly (readonly RowPart[])[] = [
    ["COMPANY", { x: "y" }],
    ["CATEGORY", "UNRESOLVED", "uuid-1", [], {}],
    ["CATEGORY", "UNRESOLVED", "u", [[{ ISIN: "IE0001" }, 3]], { ISIN: "US1" }],
    ["group:sector:45"],
    ["i:u", [[{ ISIN: "A" }, 0], [{ ISIN: "B" }, 12]], { symbol: "S" }],
    ["COMPANY", 7, "x"],
  ];
  assertEquals(parts.map((key) => keyText(rowKeyOf(...key))), VECTORS.keys);
  assertEquals(keyText(rowKeyOf("COMPANY", { namespace: "ISIN", value: "XS0000000038" })), "COMPANY|ISIN:XS0000000038");
});

Deno.test("golden pretty printer writes the bytes of the golden files", () => {
  for (const name of ["standard", "performance"]) {
    const golden = readGolden(name);
    assertEquals(prettyWithNulls(sorted(toOut(parseStrict(golden)))) + "\n", golden, name);
  }
});

Deno.test("golden text of page data sorts the keys and names the build", () => {
  const text = goldenText('{"b":1.50,"run":{"version":"1.2.3"},"a":[]}');
  assertEquals(text, '{\n  "a": [],\n  "b": 1.50,\n  "run": {\n    "version": "(build)"\n  }\n}\n');
});

Deno.test("golden comparison names the first differing line", () => {
  const golden = readGolden("standard");
  assertThrows(() => assertGoldenData("standard", '{"a":1}'), Error, "differs from standard.json");
  assert(golden.endsWith("}\n"));
});

Deno.test("page data of the rich input is compact, sorted and ends with a line break", async () => {
  const input = await richPageInput();
  const text = json(input);
  assert(text.endsWith("}\n"));
  assertFalse(text.includes("\n", 0) && text.indexOf("\n") < text.length - 1);
  const root = JSON.parse(text);
  assertEquals(Object.keys(root), Object.keys(root).toSorted());
  assertEquals(root.schemaVersion, "1.4.0");
  assertEquals(root.generatedAt, "2026-01-17T12:00:00Z");
  assertEquals(root.run.version, "9.9.9");
  assertEquals(json(input), text);
});

Deno.test("page data holds no secret and no markup of a name", async () => {
  const text = json(await richPageInput());
  assertFalse(/api[-_ ]?key|token|secret|bearer/i.test(text));
  assertFalse(text.includes("<script"));
});

Deno.test("page data writes the new page and removes the preview", async () => {
  using folder = new TempFolder();
  const input = await richPageInput();
  Deno.writeTextFileSync(join(folder.root, PREVIEW_PAGE), "old");
  assert(write(folder.root, input, "<html>" + SLOT + "</html>"));
  const data = Deno.readTextFileSync(join(folder.root, FILE));
  assertEquals(data, json(input));
  const page = Deno.readTextFileSync(join(folder.root, MAIN_PAGE));
  assertStringIncludes(page, '<script type="application/json" id="lens-data">{');
  assertFalse(exists(join(folder.root, PREVIEW_PAGE)));
  assertEquals([...Deno.readDirSync(folder.root)].map((e) => e.name).toSorted(), [MAIN_PAGE, FILE]);
});

Deno.test("page data without a template leaves the page to the caller", async () => {
  using folder = new TempFolder();
  assertFalse(write(folder.root, await richPageInput(), null));
  assertEquals([...Deno.readDirSync(folder.root)].map((e) => e.name), [FILE]);
});

Deno.test("page data refuses a template without a slot and leaves the data written", async () => {
  using folder = new TempFolder();
  const input = await richPageInput();
  assertThrows(() => write(folder.root, input, "<html></html>"), IoError);
  assertEquals([...Deno.readDirSync(folder.root)].map((e) => e.name), [FILE]);
});
