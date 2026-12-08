// Port of TreemapParityTest: the page script draws zoomed treemap levels with its own copy of the layout. On a shared
// fixture it must give exactly what the TypeScript layout, merge, label and colour give. The Java test runs the script
// in Node.js; here `new Function` runs the same script text in Deno, with the fixture as its input.
import { assert, assertEquals } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import { tileStyle } from "../../src/page/chart_colors.ts";
import { rowKeyOf } from "../../src/page/look_through_view_presenter.ts";
import type { ChartCompany } from "../../src/page/look_through_view_presenter.ts";
import { merge, mergedLabel, upperPercent } from "../../src/page/page_writer.ts";
import { LAYOUT } from "../../src/page/script.ts";
import { rect, squarify } from "../../src/page/treemap_layout.ts";
import { readFixture } from "../support/fixtures.ts";

interface Fixture {
  readonly area: { x: number; y: number; w: number; h: number };
  readonly items: { w: number; last: boolean }[];
  readonly members: { w: number; d: number }[];
  readonly minArea: number;
  readonly labels: [number, number, number, number][];
  readonly colors: number[];
}

interface ScriptResult {
  readonly tiles: number[][];
  readonly shown: number[];
  readonly others: number[];
  readonly weight: number;
  readonly threshold: number;
  readonly labels: string[];
  readonly colors: string[];
}

function runScript(input: Fixture): ScriptResult {
  const body = `${LAYOUT}
const items=input.items.map((it,i)=>({w:it.w,last:it.last,i:i}));
const tiles=Lens.squarify(items,input.area).map(t=>[t.item.i,t.x,t.y,t.w,t.h]);
let sum=0;input.members.forEach(m=>sum+=m.w);
const merged=Lens.merge(input.members.map((m,i)=>({w:m.w,d:m.d,i:i})),input.area.w*input.area.h/sum,input.minArea);
const labels=input.labels.map(l=>Lens.label(l[0],l[1],l[2],l[3]));
const colors=input.colors.map(Lens.tileStyle);
return JSON.stringify({tiles:tiles,shown:merged.shown.map(m=>m.i),others:merged.others.map(m=>m.i),
  weight:merged.weight,threshold:merged.threshold,labels:labels,colors:colors});`;
  return JSON.parse(new Function("input", body)(input));
}

Deno.test("TreemapParityTest.testJavaAndPageScriptGiveTheSameTreemap", () => {
  const input = JSON.parse(readFixture("treemap/parity.json")) as Fixture;
  const js = runScript(input);

  // layout
  const items = input.items.map((it, i) => ({ index: i, weight: it.w, last: it.last }));
  const area = input.area;
  const tiles = squarify(items, (it) => it.weight, rect(area.x, area.y, area.w, area.h), (it) => it.last);
  assertEquals(js.tiles.length, tiles.length);
  tiles.forEach((t, i) => {
    const j = js.tiles[i];
    assertEquals(j[0], t.item.index, "order at " + i);
    assertEquals(j[1], t.rect.x, "x at " + i);
    assertEquals(j[2], t.rect.y, "y at " + i);
    assertEquals(j[3], t.rect.width, "width at " + i);
    assertEquals(j[4], t.rect.height, "height at " + i);
  });

  // merge of small tiles
  let sum = 0;
  const companies: ChartCompany[] = input.members.map((m, i) => {
    sum += m.w;
    return {
      key: rowKeyOf("member", i),
      label: "Member " + i,
      direct: new Dec(m.w * m.d),
      indirect: new Dec(m.w - m.w * m.d),
      total: new Dec(m.w),
      shareText: null,
      detail: null,
    };
  });
  const merged = merge(companies, 640 * 380 / sum);
  assertEquals(js.shown.length, merged.shown.length);
  assertEquals(js.others.length, merged.others.length);
  assert(Math.abs(merged.otherWeight - js.weight) <= 1e-6, `${merged.otherWeight} vs ${js.weight}`);
  assert(Math.abs(merged.threshold - js.threshold) <= 1e-9, `${merged.threshold} vs ${js.threshold}`);

  // merged-tile text and tile colour
  input.labels.forEach((l, i) => {
    assertEquals(js.labels[i], mergedLabel(l[0], l[1], l[2], l[3] > 0 ? l[3] : null));
  });
  assertEquals(js.colors.length, input.colors.length);
  input.colors.forEach((c, i) => assertEquals(js.colors[i], tileStyle(c)));
});

Deno.test("TreemapParityTest.testMergedLabelText", () => {
  // 3,882 companies worth 331,000.00 of 1,000,000.00 (hundredths), each below 512.50
  assertEquals(mergedLabel(3882, 33_100_000, 51_250, 100_000_000), "3,882 companies, 33.1%, each below 0.052%");
  assertEquals(mergedLabel(1, 1000, 3000, 100_000_000), "1 company, 0.0%, each below 0.003%");
  assertEquals(mergedLabel(12, 500, 40, null), "12 companies");
  assertEquals(upperPercent(0.05), "0.05");
  assertEquals(upperPercent(0.05125), "0.052");
  assertEquals(upperPercent(1.21), "1.3");
});
