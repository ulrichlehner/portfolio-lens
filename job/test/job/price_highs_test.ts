// The highest prices kept across runs (change add-action-plan, design D3a).
import { assertEquals } from "@std/assert";
import { join } from "node:path";
import * as PriceHighs from "../../src/job/price_highs.ts";
import { TempFolder } from "../support/temp_folder.ts";

Deno.test("price highs: written and read back, by instrument id", () => {
  using temp = new TempFolder();
  const highs = new Map([["b", { date: "2026-06-20", price: 148 }], ["a", { date: "2026-07-01", price: 12.5 }]]);
  assertEquals(PriceHighs.write(temp.root, highs), true);
  assertEquals(PriceHighs.read(temp.root), new Map([["a", highs.get("a")!], ["b", highs.get("b")!]]));
  const text = Deno.readTextFileSync(join(temp.root, PriceHighs.FILE));
  assertEquals(text.indexOf('"a"') < text.indexOf('"b"'), true, "sorted by id");
});

Deno.test("price highs: a missing, unreadable or foreign file counts as empty", () => {
  using temp = new TempFolder();
  assertEquals(PriceHighs.read(temp.root).size, 0);
  Deno.writeTextFileSync(join(temp.root, PriceHighs.FILE), "{not json");
  assertEquals(PriceHighs.read(temp.root).size, 0);
  Deno.writeTextFileSync(join(temp.root, PriceHighs.FILE), '{"version":2,"highs":{"a":{"date":"x","price":1}}}');
  assertEquals(PriceHighs.read(temp.root).size, 0);
  Deno.writeTextFileSync(join(temp.root, PriceHighs.FILE), '{"version":1,"highs":{"a":{"date":"x","price":"1"}}}');
  assertEquals(PriceHighs.read(temp.root).size, 0, "a price that is not a number is left out");
});

Deno.test("price highs: a directory that cannot be written gives false", () => {
  using temp = new TempFolder();
  const file = join(temp.root, "a-file");
  Deno.writeTextFileSync(file, "");
  assertEquals(PriceHighs.write(file, new Map()), false);
});
