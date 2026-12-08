// Port of GrowthChartTest: the growth chart and the gold line of the lead card (change lead-chart-and-gold), on
// invented figures.
import { assert, assertEquals, assertFalse } from "@std/assert";
import type { GrowthPoint } from "../../src/core/monthly_returns.ts";
import { html } from "../../src/page/growth_chart.ts";

const p = (date: string, portfolio: number, benchmark: number, gold: number | null): GrowthPoint => ({
  date,
  portfolio,
  benchmark,
  gold,
});

const count = (text: string, part: string) => text.split(part).length - 1;

Deno.test("GrowthChartTest.testThreeLinesWithEndValuesAndTextEquivalent", () => {
  const points = [
    p("2026-01-20", 100, 100, 100),
    p("2026-02-20", 101.5, 102, 90),
    p("2026-03-20", 100.99, 104, 110),
  ];
  const out = html(points, "Gold");
  assertEquals(count(out, "<polyline "), 3);
  // the portfolio is drawn last, so it lies on top
  assert(out.lastIndexOf('<polyline class="port"') > out.lastIndexOf('<polyline class="gold"'));
  assert(out.includes('vector-effect="non-scaling-stroke"'));
  for (const end of [">101.0</span>", ">104.0</span>", ">110.0</span>"]) assert(out.includes(end), end);
  assert(out.includes('<li class="gold">Gold</li>'));
  // the values as a table, one row per boundary
  const details = out.substring(out.indexOf('<details class="growth-values">'));
  assertEquals(count(details, "<tr>"), 4);
  assert(details.includes("<td>90.0</td>"));
});

Deno.test("GrowthChartTest.testWithoutGoldAndTooShort", () => {
  const points = [
    p("2026-01-20", 100, 100, null),
    p("2026-02-20", 99, 101, null),
    p("2026-03-20", 98, 102, null),
  ];
  const out = html(points, "Gold");
  assertEquals(count(out, "<polyline "), 2);
  assertFalse(out.includes('class="gold"'));
  assertEquals(html(points.slice(0, 2), "Gold"), "");
});

Deno.test("GrowthChartTest.testEndLabelsDoNotOverlap", () => {
  // three lines ending at almost the same value get labels at least one line height apart
  const points = [
    p("2026-01-20", 100, 100, 100),
    p("2026-02-20", 120, 80, 100),
    p("2026-03-20", 105, 105.2, 105.1),
  ];
  const out = html(points, "Gold");
  const tops = [...out.matchAll(/growth-end [a-z]+" style="top:([0-9.]+)%/g)].map((m) => parseFloat(m[1])).sort((
    a,
    b,
  ) => a - b);
  assertEquals(tops.length, 3);
  for (let i = 1; i < tops.length; i++) assert(tops[i] - tops[i - 1] >= 10.9, tops.toString());
});
