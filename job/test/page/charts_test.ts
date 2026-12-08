// Port of ChartsTest: the small charts of the page: value ranges, table cell bars and Review chart layers, on invented
// values.
import { assert, assertAlmostEquals, assertEquals, assertFalse } from "@std/assert";
import { BENCH, cellBar, cellMark, colourOf, Domain, Layers, pct, TOTAL } from "../../src/page/charts.ts";

function property(style: string, name: string): number {
  const m = new RegExp(`--${name}:([0-9.]+)%`).exec(style);
  assert(m != null, `${name} in ${style}`);
  return parseFloat(m[1]);
}

function list(style: string, name: string): string {
  const m = new RegExp(`${name}:([^;]*)`).exec(style);
  assert(m != null, `${name} in ${style}`);
  return m[1];
}

/** The number of top-level entries of a comma separated list, ignoring commas inside parentheses. */
function entries(text: string): number {
  let depth = 0;
  let count = 1;
  for (const c of text) {
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "," && depth === 0) count++;
  }
  return count;
}

Deno.test("ChartsTest.testDomainOfAlwaysContainsZeroAndScales", () => {
  const domain = Domain.of([-1, 3]);
  assert(domain.holdsZero());
  assertAlmostEquals(domain.zero(), 25, 1e-9);
  assertAlmostEquals(domain.at(-1), 0, 1e-9);
  assertAlmostEquals(domain.at(3), 100, 1e-9);
  const positive = Domain.of([2, 4]);
  assert(positive.holdsZero());
  assertAlmostEquals(positive.zero(), 0, 1e-9);
  assertAlmostEquals(positive.at(2), 50, 1e-9);
  const negative = Domain.of([-4, -2]);
  assertAlmostEquals(negative.zero(), 100, 1e-9);
  // no values or equal values still give a range of positive width
  const empty = Domain.of([]);
  assert(empty.max > empty.min);
  assert(Domain.of([0, 0]).max > 0);
});

Deno.test("ChartsTest.testDomainSpanHasNoZeroAndKeepsAMargin", () => {
  const domain = Domain.span([1000, 1100]);
  assertFalse(domain.holdsZero());
  assert(domain.at(1000) > 0 && domain.at(1000) < 10, "min " + domain.at(1000));
  assert(domain.at(1100) < 100 && domain.at(1100) > 90, "max " + domain.at(1100));
  assert(domain.at(1000) < domain.at(1050) && domain.at(1050) < domain.at(1100));
  assertEquals(Domain.span([]), new Domain(0, 1));
  // one value only still gives a range
  const single = Domain.span([500]);
  assert(single.max > single.min);
});

Deno.test("ChartsTest.testAtClampsToTheChart", () => {
  const domain = Domain.of([-1, 3]);
  assertEquals(domain.at(-100), 0);
  assertEquals(domain.at(100), 100);
});

Deno.test("ChartsTest.testCellBarForAPositiveValue", () => {
  const domain = Domain.of([-1, 3]);
  const style = cellBar(domain, 2);
  assertAlmostEquals(property(style, "z"), 25, 0.05);
  assertAlmostEquals(property(style, "a"), 25, 0.05);
  assertAlmostEquals(property(style, "b"), 75, 0.05);
  assert(style.endsWith("--bc:var(--c-pos)"), style);
});

Deno.test("ChartsTest.testCellBarForANegativeValue", () => {
  const domain = Domain.of([-1, 3]);
  const style = cellBar(domain, -1);
  assertAlmostEquals(property(style, "z"), 25, 0.05);
  assertAlmostEquals(property(style, "a"), 0, 0.05);
  assertAlmostEquals(property(style, "b"), 25, 0.05);
  assert(style.endsWith("--bc:var(--c-neg)"), style);
});

Deno.test("ChartsTest.testCellBarWithoutZeroInTheRangeHasNoZeroLine", () => {
  const domain = Domain.span([100, 200]);
  const style = cellBar(domain, 120, 180, TOTAL);
  assertFalse(style.includes("--z:"), style);
  assert(property(style, "a") < property(style, "b"));
  assert(style.endsWith("--bc:var(--muted)"), style);
  // from and to may come in either order
  assertEquals(cellBar(domain, 180, 120, TOTAL), style);
});

Deno.test("ChartsTest.testCellBarIsAtLeastHalfAPercentWide", () => {
  const domain = Domain.of([-1000, 1000]);
  const style = cellBar(domain, 0.001);
  assert(property(style, "b") - property(style, "a") >= 0.5 - 1e-9, style);
  const zero = cellBar(domain, 0);
  assert(property(zero, "b") - property(zero, "a") >= 0.5 - 1e-9, zero);
});

Deno.test("ChartsTest.testCellMarkIsNarrowAndMuted", () => {
  const domain = Domain.span([100, 200]);
  const style = cellMark(domain, 150);
  assert(style.includes("--bc:var(--muted)"), style);
  const width = property(style, "b") - property(style, "a");
  assert(width > 0 && width <= 1.5, style);
  const middle = (property(style, "a") + property(style, "b")) / 2;
  assertAlmostEquals(middle, domain.at(150), 0.2);
});

Deno.test("ChartsTest.testColourFollowsTheSign", () => {
  assertEquals(colourOf(-0.01), "--c-neg");
  assertEquals(colourOf(0.01), "--c-pos");
  assertEquals(colourOf(0), "--c-pos");
});

Deno.test("ChartsTest.testPctDropsAZeroDecimal", () => {
  assertEquals(pct(25), "25%");
  assertEquals(pct(29.7), "29.7%");
  assertEquals(pct(0), "0%");
});

Deno.test("ChartsTest.testLayersStyleHasOneEntryPerLayerInEveryList", () => {
  const domain = Domain.of([-1, 3]);
  const layers = new Layers(domain).zero().threshold(1).bar(0, 2).bar(1, -1).dot(2, 1.5, BENCH);
  assertEquals(layers.layers(), 5);
  const style = layers.style();
  assert(style.startsWith("background-image:"), style);
  for (const name of ["background-image", "background-size", "background-position", "background-repeat"]) {
    assertEquals(entries(list(style, name)), 5, `${name} in ${style}`);
  }
});

Deno.test("ChartsTest.testLayerKinds", () => {
  const domain = Domain.of([-1, 3]);
  const threshold = new Layers(domain).threshold(1).style();
  assertEquals(list(threshold, "background-repeat"), "repeat-y");
  assert(list(threshold, "background-image").includes("linear-gradient"), threshold);
  const dot = new Layers(domain).dot(0, 1, BENCH).style();
  assert(list(dot, "background-image").startsWith("radial-gradient("), dot);
  assert(dot.includes("var(--c-bench)"), dot);
  const bar = new Layers(domain).bar(0, -1).style();
  assert(bar.includes("var(--c-neg)") && bar.includes("no-repeat"), bar);
  assertEquals(new Layers(domain).layers(), 0);
});
