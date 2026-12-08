// Port of TreemapLayoutTest.
import { assert, assertAlmostEquals, assertEquals } from "@std/assert";
import { area as areaOf, GROUP_BORDER, GROUP_HEADER, grouped, rect, squarify } from "../../src/page/treemap_layout.ts";

const AREA = rect(0, 0, 600, 400);
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const identity = (w: number) => w;

Deno.test("TreemapLayoutTest.testTilesCoverTheAreaInProportion", () => {
  const weights = [6, 6, 4, 3, 2, 2, 1];
  const tiles = squarify(weights, identity, AREA);
  assertEquals(tiles.length, weights.length);
  assertAlmostEquals(sum(tiles.map((t) => areaOf(t.rect))), areaOf(AREA), 1e-6);
  const total = sum(weights);
  for (const tile of tiles) assertAlmostEquals(areaOf(tile.rect), tile.item / total * areaOf(AREA), 1e-6);
  for (const tile of tiles) {
    const r = tile.rect;
    assert(
      r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.width <= 600 + 1e-6 && r.y + r.height <= 400 + 1e-6,
      JSON.stringify(r),
    );
  }
});

Deno.test("TreemapLayoutTest.testTilesAreSquarishForThePaperExample", () => {
  // the example of the paper: 6 x 4 area, weights 6 6 4 3 2 2 1
  const tiles = squarify([6, 6, 4, 3, 2, 2, 1], identity, rect(0, 0, 6, 4));
  const worst = Math.max(...tiles.map((t) => Math.max(t.rect.width / t.rect.height, t.rect.height / t.rect.width)));
  assert(worst < 3, "worst aspect ratio " + worst);
});

Deno.test("TreemapLayoutTest.testHundredsOfTinyCompaniesKeepOwnTilesInSizeOrder", () => {
  const weights = [1000];
  for (let i = 0; i < 500; i++) weights.push(0.01 + i * 0.0001);
  const tiles = squarify(weights, identity, AREA);
  assertEquals(tiles.length, 501);
  assertEquals(tiles[0].item, 1000);
  for (let i = 1; i < tiles.length; i++) assert(tiles[i - 1].item >= tiles[i].item);
  assert(tiles.every((t) => areaOf(t.rect) > 0));
  assertAlmostEquals(sum(tiles.map((t) => areaOf(t.rect))), areaOf(AREA), 1e-6);
});

Deno.test("TreemapLayoutTest.testZeroWeightsAndEmptyAreaAreSkipped", () => {
  assertEquals(squarify([0, -1], identity, AREA), []);
  assertEquals(squarify([1], identity, rect(0, 0, 0, 10)), []);
});

Deno.test("TreemapLayoutTest.testGroupsGetHeaderStripAndMembersInside", () => {
  interface Group {
    readonly name: string;
    readonly members: readonly number[];
  }
  const groups: Group[] = [{ name: "A", members: [5, 3] }, { name: "B", members: [2] }];
  const layout = grouped(groups, (g) => sum(g.members), (g) => g.members, identity, AREA);
  assertEquals(layout.length, 2);
  const first = layout[0];
  assert(first.header);
  for (const member of first.members) {
    assert(member.rect.y >= first.rect.y + GROUP_HEADER - 1e-9);
    assert(member.rect.x >= first.rect.x);
  }
  const memberArea = sum(first.members.map((t) => areaOf(t.rect)));
  const inner = (first.rect.width - 2 * GROUP_BORDER) * (first.rect.height - GROUP_HEADER - GROUP_BORDER);
  assertAlmostEquals(memberArea, inner, 1e-6);
});

Deno.test("TreemapLayoutTest.testMergedTileIsPlacedLast", () => {
  const tiles = squarify([50, 10, 8, 6], identity, AREA, (w) => w === 50);
  assertEquals(tiles[tiles.length - 1].item, 50);
  assertEquals(tiles[0].item, 10);
  assertAlmostEquals(sum(tiles.map((t) => areaOf(t.rect))), areaOf(AREA), 1e-6);
});
