// Port of ChartColorsTest.
import { assert, assertEquals } from "@std/assert";
import { directPercent, tileStyle } from "../../src/page/chart_colors.ts";
import { CSS } from "../../src/page/style.ts";

Deno.test("ChartColorsTest.testTileCarriesItsDirectPartForTheStylesheetMix", () => {
  assertEquals(tileStyle(0), "--d:0%");
  assertEquals(tileStyle(1), "--d:100%");
  assertEquals(tileStyle(0.5), "--d:50%");
});

Deno.test("ChartColorsTest.testTwentyStepsAndClamping", () => {
  assertEquals(directPercent(0.51), 50);
  assertEquals(directPercent(0.525), 55);
  assertEquals(directPercent(3), 100);
  assertEquals(directPercent(-1), 0);
});

Deno.test("ChartColorsTest.testTheStylesheetMixesTheTwoTokens", () => {
  assert(CSS.includes(".tm-tile{fill:color-mix(in srgb,var(--c-direct) var(--d),var(--c-indirect))"));
});

Deno.test("directPercent of NaN is 0, as Math.round of NaN is in Java", () => {
  assertEquals(directPercent(NaN), 0);
});
