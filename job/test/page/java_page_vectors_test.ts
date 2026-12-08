// The vectors are fixed test data: the Java code wrote them and is gone (it was removed from the repository), so they
// are not regenerated. A change of the port that changes the output must change the port back, not the vectors.
// The text of the page building blocks against what the Java code writes. The vectors in
// test/data/java_page_vectors.json were produced by running the Java classes (`String.format("%.1f")`, `Charts`,
// `GrowthChart`, `LevelWords`, `TreemapLayout`, `Html`, `Views`, `ChartColors`) on the inputs below; the digests pin
// every text of `Texts` (in the order of their names) and the whole style sheet, so the classic page can come out byte for byte like Java's.
import { assert, assertEquals } from "@std/assert";
import { Dec } from "../../src/core/decimal.ts";
import type { Level } from "../../src/core/excess_level.ts";
import { EXCLUSIONS } from "../../src/core/trade_mirror.ts";
import { cellBar, cellMark, colourOf, Domain, Layers, pct } from "../../src/page/charts.ts";
import { directPercent, tileStyle } from "../../src/page/chart_colors.ts";
import { html as growthHtml, number } from "../../src/page/growth_chart.ts";
import { escape, hint, scriptJson } from "../../src/page/html.ts";
import { formatFixed } from "../../src/page/java_format.ts";
import * as LevelWords from "../../src/page/level_words.ts";
import { CSS } from "../../src/page/style.ts";
import * as Texts from "../../src/page/texts.ts";
import { grouped, inset, type Rect, rect, squarify } from "../../src/page/treemap_layout.ts";
import * as Views from "../../src/page/views.ts";

interface Vectors {
  textsCount: number;
  textsSha256: string;
  styleSha256: string;
  styleLength: number;
  fixed: { bits: string; text: string; pct: string }[];
  nonFinite: { text: string; isNaN: boolean; sign: number }[];
  escape: { in: string; out: string; script: string }[];
  escapeNull: string;
  viewsIds: string;
  viewHeadings: Record<string, string>;
  chartColors: { in: number; percent: number; style: string }[];
  domains: {
    kind: "of" | "span" | "padded";
    values: number[];
    min: string;
    max: string;
    holdsZero: boolean;
    zero: string;
    cases: {
      at: number;
      pos: string;
      bar: string;
      mark: string;
      bar4: string;
      bar4r: string;
      colour: string;
    }[];
    layers: { count: number; layers: number; style: string }[];
  }[];
  layerScript: (string | number)[][];
  growth: {
    points: { date: string; portfolio: number; benchmark: number; gold: number | null }[];
    goldLabel: string;
    html: string;
    number: string;
  }[];
  levelWords: {
    difference: string;
    swing: string;
    level: Level;
    name: string;
    verdict: string;
    verdictTaxes: string;
    plain: string;
    explanation: string;
    alternative: string;
    scale: string;
    swings: string;
  }[];
  shortHistory: string;
  squarify: {
    weights: number[];
    area: string;
    lastIsMax: boolean;
    tiles: { item: number; rect: string }[];
  }[];
  grouped: {
    groups: number[][];
    area: string;
    lastIsOne: boolean;
    layout: { group: number[]; rect: string; header: boolean; members: { item: number; rect: string }[] }[];
  }[];
  treemapConstants: { header: number; border: number; minWidth: number; minHeight: number };
  inset: string;
  insetClamped: string;
  leftOut: Record<string, string>;
}

const VECTORS: Vectors = JSON.parse(Deno.readTextFileSync(new URL("../data/java_page_vectors.json", import.meta.url)));

const doubleOf = (bits: string): number => {
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, BigInt("0x" + bits));
  return view.getFloat64(0);
};

const bitsOf = (value: number): string => {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  return view.getBigUint64(0).toString(16);
};

const rectText = (r: Rect) => [r.x, r.y, r.width, r.height].map(bitsOf).join(" ");
const rectOf = (text: string): Rect => {
  const [x, y, width, height] = text.split(" ").map(doubleOf);
  return rect(x, y, width, height);
};

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.test("every text of Texts has the value of the Java constant", async () => {
  const entries = Object.entries(Texts).filter(([, value]) => typeof value === "string");
  assertEquals(entries.length, VECTORS.textsCount);
  assertEquals(await sha256(entries.map(([key, value]) => `${key}=${value}\n`).join("")), VECTORS.textsSha256);
});

Deno.test("the style sheet is the Java text block", async () => {
  assertEquals(CSS.length, VECTORS.styleLength);
  assertEquals(await sha256(CSS), VECTORS.styleSha256);
});

Deno.test("the reasons for leaving an instrument out are the Java words", () => {
  assertEquals(EXCLUSIONS.length, Object.keys(VECTORS.leftOut).length);
  for (const reason of EXCLUSIONS) assertEquals(Texts.leftOutReason(reason), VECTORS.leftOut[reason], reason);
});

Deno.test("String.format %.1f: half up on the shortest digits of the double", () => {
  assert(VECTORS.fixed.length > 1000);
  for (const { bits, text, pct: percent } of VECTORS.fixed) {
    const value = doubleOf(bits);
    assertEquals(formatFixed(value, 1), text, bits);
    assertEquals(number(value), text, bits);
    assertEquals(pct(value), percent, bits);
  }
  assertEquals(formatFixed(NaN, 1), VECTORS.nonFinite[0].text);
  assertEquals(formatFixed(Infinity, 1), VECTORS.nonFinite[1].text);
  assertEquals(formatFixed(-Infinity, 1), VECTORS.nonFinite[2].text);
});

Deno.test("Html.escape and scriptJson", () => {
  for (const { in: text, out, script } of VECTORS.escape) {
    assertEquals(escape(text), out, JSON.stringify(text));
    assertEquals(scriptJson(text), script, JSON.stringify(text));
  }
  assertEquals(escape(null), VECTORS.escapeNull);
  assertEquals(
    hint("a < b"),
    '<details class="hint"><summary aria-label="Explanation">&#9432;</summary><p>a &lt; b</p></details>',
  );
});

Deno.test("Views: the ids as a script literal and the headings", () => {
  assertEquals(Views.idsJs(), VECTORS.viewsIds);
  for (const [id, heading] of Object.entries(VECTORS.viewHeadings)) assertEquals(Views.heading(id), heading);
  assertEquals(Views.ALL.map((v) => v.id), Object.keys(VECTORS.viewHeadings));
  let thrown = false;
  try {
    Views.heading("nowhere");
  } catch {
    thrown = true;
  }
  assert(thrown);
});

Deno.test("ChartColors: percent and tile style", () => {
  for (const { in: fraction, percent, style } of VECTORS.chartColors) {
    assertEquals(directPercent(fraction), percent, String(fraction));
    assertEquals(tileStyle(fraction), style, String(fraction));
  }
});

Deno.test("Charts: domains, cell bars, marks and layers", () => {
  for (const d of VECTORS.domains) {
    const base = d.kind === "span" ? Domain.span(d.values) : Domain.of(d.values);
    const domain = d.kind === "padded" ? base.padded(0.05) : base;
    assertEquals(bitsOf(domain.min), d.min);
    assertEquals(bitsOf(domain.max), d.max);
    assertEquals(domain.holdsZero(), d.holdsZero);
    assertEquals(bitsOf(domain.zero()), d.zero);
    for (const c of d.cases) {
      assertEquals(bitsOf(domain.at(c.at)), c.pos, `at ${c.at}`);
      assertEquals(cellBar(domain, c.at), c.bar, `bar ${c.at}`);
      assertEquals(cellMark(domain, c.at), c.mark, `mark ${c.at}`);
      assertEquals(cellBar(domain, c.at / 2, c.at, "--muted"), c.bar4, `bar4 ${c.at}`);
      assertEquals(cellBar(domain, c.at, c.at / 2, "--c-bench"), c.bar4r, `bar4r ${c.at}`);
      assertEquals(colourOf(c.at), c.colour);
    }
    for (const l of d.layers) {
      const layers = new Layers(domain);
      for (const step of VECTORS.layerScript.slice(0, l.count)) {
        switch (step[0]) {
          case "zero":
            layers.zero();
            break;
          case "threshold":
            layers.threshold(step[1] as number);
            break;
          case "bar1":
            layers.bar(step[1] as number, step[2] as number);
            break;
          case "bar3":
            layers.bar(step[1] as number, step[2] as number, step[3] as number, step[4] as string);
            break;
          default:
            layers.dot(step[1] as number, step[2] as number, step[3] as string);
        }
      }
      assertEquals(layers.layers(), l.layers);
      assertEquals(layers.style(), l.style, `${d.kind} ${d.values} with ${l.count} layers`);
    }
  }
});

Deno.test("GrowthChart: the markup of invented series", () => {
  assert(VECTORS.growth.length > 10);
  for (const g of VECTORS.growth) {
    assertEquals(growthHtml(g.points, g.goldLabel), g.html);
    assertEquals(number(g.points[0].portfolio), g.number);
  }
});

Deno.test("LevelWords: names, verdicts, explanations, text alternatives and the scale", () => {
  assert(VECTORS.levelWords.length > 20);
  for (const w of VECTORS.levelWords) {
    const reading = { difference: new Dec(w.difference), swing: new Dec(w.swing), level: w.level };
    const where = `${w.level} ${w.difference} ${w.swing}`;
    assertEquals(LevelWords.name(w.level), w.name, where);
    assertEquals(LevelWords.verdict(reading, "<b>5.00 pp</b>", ""), w.verdict, where);
    assertEquals(LevelWords.verdict(reading, "3 & 4", " (after taxes)"), w.verdictTaxes, where);
    assertEquals(LevelWords.plainPoints(reading.difference), w.plain, where);
    assertEquals(LevelWords.explanation(reading), w.explanation, where);
    assertEquals(LevelWords.alternative(reading), w.alternative, where);
    assertEquals(LevelWords.scale(reading), w.scale, where);
  }
  assertEquals(LevelWords.shortHistory(), VECTORS.shortHistory);
});

Deno.test("LevelWords.verdict puts the size in place of the marker without reading it as a pattern", () => {
  const reading = { difference: new Dec("0.1"), swing: new Dec("0.02"), level: "CLEARLY_AHEAD" as const };
  assertEquals(LevelWords.verdict(reading, "$& $1 $$", ""), "Clearly ahead of the benchmark by $& $1 $$");
});

Deno.test("TreemapLayout.squarify: the rectangles of Java, bit for bit", () => {
  assert(VECTORS.squarify.length > 30);
  for (const s of VECTORS.squarify) {
    const max = Math.max(...s.weights);
    const tiles = s.lastIsMax
      ? squarify(s.weights, (w) => w, rectOf(s.area), (w) => w === max)
      : squarify(s.weights, (w) => w, rectOf(s.area));
    assertEquals(tiles.map((t) => ({ item: t.item, rect: rectText(t.rect) })), s.tiles, JSON.stringify(s.weights));
  }
});

Deno.test("TreemapLayout.grouped: the rectangles of Java, bit for bit", () => {
  assert(VECTORS.grouped.length > 10);
  const total = (group: readonly number[]) => group.reduce((sum, w) => sum + w, 0);
  for (const g of VECTORS.grouped) {
    const layout = g.lastIsOne
      ? grouped(g.groups, total, (x) => x, (w) => w, rectOf(g.area), (w) => w === 1)
      : grouped(g.groups, total, (x) => x, (w) => w, rectOf(g.area));
    assertEquals(
      layout.map((t) => ({
        group: t.group,
        rect: rectText(t.rect),
        header: t.header,
        members: t.members.map((m) => ({ item: m.item, rect: rectText(m.rect) })),
      })),
      g.layout,
    );
  }
});

Deno.test("TreemapLayout: the constants and the inset of a rectangle", async () => {
  const c = VECTORS.treemapConstants;
  const layout = await import("../../src/page/treemap_layout.ts");
  assertEquals(
    [layout.GROUP_HEADER, layout.GROUP_BORDER, layout.MINIMUM_GROUP_WIDTH, layout.MINIMUM_GROUP_HEIGHT],
    [c.header, c.border, c.minWidth, c.minHeight],
  );
  assertEquals(rectText(inset(rect(1.5, 2.5, 10, 8), 1, 2, 3, 4)), VECTORS.inset);
  assertEquals(rectText(inset(rect(1, 1, 3, 3), 2, 2, 2, 2)), VECTORS.insetClamped);
});
