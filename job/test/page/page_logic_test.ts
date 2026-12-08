// Port of PageLogicTest: the page script keeps its address, the levels of the treemap, the breadcrumb and the search in
// DOM-free functions. They run here in Deno (the Java test runs them in Node.js) on a synthetic data block of about 300
// companies, and the results are compared with values derived from the same data. The script is plain JavaScript: the
// text of `LAYOUT` is evaluated as the body of a function that returns `Lens`.
import { assert, assertAlmostEquals, assertEquals, assertFalse, assertNotEquals } from "@std/assert";
import { LAYOUT } from "../../src/page/script.ts";
import * as Views from "../../src/page/views.ts";

const COMPANIES = 300;
const ZEBRA = 270;
const EMPTY = 299;
const AREA = 640.0 * 380.0;
const MIN_AREA = 140;

// deno-lint-ignore no-explicit-any
type Json = any;

// deno-lint-ignore no-explicit-any
const Lens: Record<string, (...args: any[]) => unknown> = new Function(LAYOUT + "\nreturn Lens;")();

class Data {
  readonly direct: number[] = [];
  readonly indirect: number[] = [];
  readonly data: Json;

  constructor() {
    const companies: Json[] = [];
    for (let i = 0; i < COMPANIES; i++) {
      const total = i === EMPTY ? 0 : Math.round(1e12 * Math.pow(0.93, i));
      this.direct[i] = Math.round(total * 0.4);
      this.indirect[i] = total - this.direct[i];
      const name = i === ZEBRA ? "Synthetic Zebra Inc." : `Synthetic Company ${String(i).padStart(3, "0")}`;
      companies.push([i, name, this.direct[i], this.indirect[i], i, []]);
    }
    const sector: Json[] = [];
    // reverse order and a company without weight, so that sorting and filtering matter
    const first = [member(EMPTY, 1)];
    for (let i = 9; i >= 0; i--) first.push(member(i, 1));
    sector.push(first);
    sector.push([member(20, 1), member(21, 1)]);
    const region = [[member(3, 0.25), member(5, 1)]];
    this.data = {
      c: companies,
      g: { SECTOR: sector, REVENUE_REGION: region },
      chartWidth: 640,
      chartHeight: 380,
      minTileArea: 140,
    };
  }

  total(i: number): number {
    return this.direct[i] + this.indirect[i];
  }
}

const member = (company: number, factor: number): Json => [company, factor, company];

const roundTrip = (value: unknown): Json => JSON.parse(JSON.stringify(value === undefined ? null : value));

/** Calls `Lens.<function>` with the arguments; the text "$D" stands for the data block. */
function call(data: Data, fn: string, ...args: unknown[]): Json {
  const input = roundTrip({ D: data.data, fn, args });
  const resolved = input.args.map((a: unknown) => a === "$D" ? input.D : a);
  return roundTrip(Lens[fn].apply(null, resolved));
}

const ints = (array: Json[], field: string | null): number[] => array.map((e) => field == null ? e : e[field]);

function assertAddress(a: Json, grouping: string | null, zoomKey: string | null, depth: number | null, chart: string) {
  if (grouping == null) assertEquals(a.g, null);
  else assertEquals(a.g, grouping);
  if (zoomKey == null) assertEquals(a.zoom, null);
  else {
    assertEquals(a.zoom.key, zoomKey);
    assertEquals(a.zoom.depth, depth);
  }
  assertEquals(a.chart, chart);
}

const address = (data: Data, hash: string): Json => call(data, "parseAddress", hash);

Deno.test("PageLogicTest.testParseAddress", () => {
  const data = new Data();
  assertAddress(address(data, "#grouping=SECTOR&zoom=3.1"), "SECTOR", "3", 1, "treemap");
  assertAddress(address(data, "#grouping=COUNTRY&zoom=2.0"), "COUNTRY", "2", 0, "treemap");
  assertAddress(address(data, "#chart=overlap&grouping=COMPANY"), "COMPANY", null, null, "treemap");
  assertAddress(address(data, "#grouping=SECTOR&chart=overlap"), "SECTOR", null, null, "treemap");
  assertAddress(address(data, "#grouping=COMPANY&zoom=all.2&foo=bar"), "COMPANY", "all", 2, "treemap");
  assertAddress(address(data, ""), null, null, null, "treemap");
  assertAddress(address(data, "#nonsense"), null, null, null, "treemap");
  assertAddress(address(data, "#grouping=SECTOR&zoom=x.y"), "SECTOR", null, null, "treemap");
  assertAddress(address(data, "#grouping=SECTOR&chart=pie"), "SECTOR", null, null, "treemap");
});

Deno.test("PageLogicTest.testPerformanceStateInTheAddress", () => {
  const data = new Data();
  const a = address(data, "#grouping=SECTOR&period=THREE_YEARS&psort=instruments.3.desc&zoom=3.1");
  assertAddress(a, "SECTOR", "3", 1, "treemap");
  assertEquals(a.period, "THREE_YEARS");
  assertEquals(a.psort, "instruments.3.desc");
  // addresses of earlier pages have none of it, and malformed values are ignored
  assertEquals(address(data, "#grouping=SECTOR").period, null);
  assertEquals(address(data, "#period=three&psort=x").period, null);
  assertEquals(address(data, "#period=three&psort=x").psort, null);

  const state = { g: "SECTOR", chart: "treemap", period: "YEAR_TO_DATE", psort: "instruments.2.asc" };
  const hash = call(data, "formatAddress", state);
  assertEquals(hash, "#grouping=SECTOR&period=YEAR_TO_DATE&psort=instruments.2.asc");
  assertEquals(address(data, hash).period, "YEAR_TO_DATE");
});

Deno.test("PageLogicTest.testViewInTheAddress", () => {
  const data = new Data();
  assertEquals(address(data, "#view=funds").view, "funds");
  assertEquals(address(data, "#view=exposure&grouping=SECTOR").view, "exposure");
  // unknown views and bare ids that are no view are ignored
  assertEquals(address(data, "#view=nonsense").view, null);
  assertEquals(address(data, "#c123").view, null);
  // a bare view id is the link of a page without scripts
  assertEquals(address(data, "#quality").view, "quality");
  const state = { view: "review", g: "SECTOR", chart: "bars", period: "THREE_YEARS" };
  assertEquals(call(data, "formatAddress", state), "#view=review&grouping=SECTOR&chart=bars&period=THREE_YEARS");
  assertEquals(call(data, "formatAddress", { view: "funds" }), "#view=funds");
});

Deno.test("PageLogicTest.testAddressWithoutViewMapsToTheViewThatHoldsIt", () => {
  const data = new Data();
  const viewOf = (hash: string) => call(data, "viewOfHash", hash);
  // grouping, chart kind or treemap level: Exposure
  assertEquals(viewOf("#grouping=SECTOR"), "exposure");
  assertEquals(viewOf("#grouping=COMPANY&zoom=all.1"), "exposure");
  assertEquals(viewOf("#zoom=3.0"), "exposure");
  assertEquals(viewOf("#chart=bars"), "exposure");
  assertEquals(viewOf("#chart=treemap"), "exposure");
  assertEquals(viewOf("#chart=overlap&grouping=COMPANY"), "exposure");
  // period or performance sort: Performance
  assertEquals(viewOf("#period=THREE_YEARS"), "performance");
  assertEquals(viewOf("#psort=instruments.2.desc"), "performance");
  // the grouping wins when an address names both
  assertEquals(viewOf("#grouping=SECTOR&period=YEAR_TO_DATE"), "exposure");
  // nothing named: Overview
  assertEquals(viewOf(""), "overview");
  assertEquals(viewOf("#"), "overview");
  assertEquals(viewOf("#nonsense"), "overview");
  assertEquals(viewOf("#period=three&psort=x"), "overview");
  assertEquals(viewOf("#sub=kinds"), "performance");
  // a view in the address always wins
  assertEquals(viewOf("#view=funds&grouping=SECTOR"), "funds");
  assertEquals(viewOf("#quality"), "quality");
  assertEquals(viewOf("#view=performance"), "performance");
});

Deno.test("PageLogicTest.testSwitchingTheViewKeepsTheRestOfTheAddress", () => {
  const data = new Data();
  // a chip or a tab changes the view and nothing else, so the grouping is not reset
  assertEquals(
    call(data, "withView", "#grouping=SECTOR&zoom=3.1&chart=bars", "review"),
    "#view=review&grouping=SECTOR&zoom=3.1&chart=bars",
  );
  assertEquals(
    call(data, "withView", "#view=exposure&grouping=SECTOR&period=THREE_YEARS&psort=instruments.2.asc", "performance"),
    "#view=performance&grouping=SECTOR&period=THREE_YEARS&psort=instruments.2.asc",
  );
  assertEquals(call(data, "withView", "", "funds"), "#view=funds");
  // an unknown view leaves the address as it is
  assertEquals(call(data, "withView", "#grouping=SECTOR", "nonsense"), "#grouping=SECTOR");
  // the result opens the view and the grouping
  const back = address(data, call(data, "withView", "#grouping=COUNTRY", "review"));
  assertEquals(back.view, "review");
  assertEquals(back.g, "COUNTRY");
});

Deno.test("PageLogicTest.testSubTabInTheAddress", () => {
  const data = new Data();
  assertEquals(address(data, "#view=performance&period=THREE_YEARS&sub=lots").sub, "lots");
  assertEquals(address(data, "#sub=Lots1").sub, null);
  assertEquals(address(data, "#grouping=SECTOR").sub, null);
  const state = { view: "performance", period: "YEAR_TO_DATE", sub: "kinds" };
  assertEquals(call(data, "formatAddress", state), "#view=performance&period=YEAR_TO_DATE&sub=kinds");
  // a view switch keeps the sub-tab
  assert(call(data, "withView", "#period=THREE_YEARS&sub=lots", "review").includes("&sub=lots"));
});

Deno.test("PageLogicTest.testNoPeriodInTheAddressSelectsTheDefaultInEveryStack", () => {
  const data = new Data();
  const periods = ["YEAR_TO_DATE", "ONE_YEAR", "THREE_YEARS", "SINCE_FIRST_TRADE"];
  // the address names no period, an unknown one, or one the page does not have: the default is selected
  assertEquals(call(data, "pick", null, periods, "ONE_YEAR"), "ONE_YEAR");
  assertEquals(
    call(
      data,
      "pick",
      address(data, "#view=overview&grouping=COMPANY&chart=bars").period == null ? null : "x",
      periods,
      "ONE_YEAR",
    ),
    "ONE_YEAR",
  );
  assertEquals(call(data, "pick", "NEXT_YEAR", periods, "ONE_YEAR"), "ONE_YEAR");
  assertEquals(call(data, "pick", "THREE_YEARS", periods, "ONE_YEAR"), "THREE_YEARS");
  // with the default shown, exactly one variant of each period stack is current: the key figures of the Performance
  // view and the Overview have a period only; the sub-tab stack has both or the sub-tab only
  let current = 0;
  for (const p of periods) if (call(data, "variantOn", p, null, "ONE_YEAR", "bridge") === true) current++;
  assertEquals(current, 1);
  let sub = 0;
  for (const p of periods) if (call(data, "variantOn", p, "bridge", "ONE_YEAR", "bridge") === true) sub++;
  assertEquals(sub, 1);
  assertFalse(call(data, "variantOn", "ONE_YEAR", "kinds", "ONE_YEAR", "bridge"));
  // the open lots have no period and follow the sub-tab alone
  assert(call(data, "variantOn", null, "lots", "THREE_YEARS", "lots"));
  assertFalse(call(data, "variantOn", null, "lots", "THREE_YEARS", "bridge"));
});

Deno.test("PageLogicTest.testChangesOfViewAndSubTabKeepEveryOtherPart", () => {
  const data = new Data();
  const all =
    "#view=exposure&grouping=COMPANY&zoom=all.1&chart=bars&period=THREE_YEARS&sub=kinds&psort=instruments.2.asc";
  assertEquals(
    call(data, "withState", all, { view: "performance", sub: "lots" }),
    "#view=performance&grouping=COMPANY&zoom=all.1&chart=bars&period=THREE_YEARS&sub=lots&psort=instruments.2.asc",
  );
  // the example of the bug: chart and the rest survive a view and a sub-tab change
  assertEquals(
    call(data, "withState", "#view=exposure&grouping=COMPANY&chart=bars", { view: "performance" }),
    "#view=performance&grouping=COMPANY&chart=bars",
  );
  assertEquals(
    call(data, "withView", all, "review"),
    "#view=review&grouping=COMPANY&zoom=all.1&chart=bars&period=THREE_YEARS&sub=kinds&psort=instruments.2.asc",
  );
  // null (the script) or an empty value removes a part: back on the default period and sub-tab
  assertEquals(
    call(data, "withState", all, { period: "", sub: "" }),
    "#view=exposure&grouping=COMPANY&zoom=all.1&chart=bars&psort=instruments.2.asc",
  );
});

Deno.test("PageLogicTest.testViewsOfTheScriptAreThoseOfTheServer", () => {
  const data = new Data();
  const views: string[] = call(data, "viewList");
  assertEquals(views, ["overview", "performance", "strategy", "review", "exposure", "funds", "quality"]);
  assertEquals(Views.ALL.map((v) => v.id), views);
});

Deno.test("PageLogicTest.testFormatAddress", () => {
  const data = new Data();
  const state: Json = { g: "SECTOR", zoom: { key: "3", depth: 2 }, chart: "bars" };
  const hash = call(data, "formatAddress", state);
  assertAddress(address(data, hash), "SECTOR", "3", 2, "bars");

  state.chart = "treemap";
  const treemap = call(data, "formatAddress", state);
  assertFalse(treemap.includes("chart="), treemap);
  assertAddress(address(data, treemap), "SECTOR", "3", 2, "treemap");

  assertEquals(call(data, "formatAddress", { g: "SECTOR", chart: "treemap" }), "#grouping=SECTOR");
});

Deno.test("PageLogicTest.testLevelOfAGroup", () => {
  const data = new Data();
  const level: Json[] = call(data, "levelMembers", "$D", "SECTOR", "0", 0);
  // companies 0 to 9 by weight, the company without weight is left out
  assertEquals(ints(level, "idx"), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (let i = 0; i < level.length; i++) {
    const m = level[i];
    assertEquals(m.w, data.total(i));
    assertAlmostEquals(m.d, data.direct[i] / data.total(i), 1e-12);
    if (i > 0) assert(level[i - 1].w > m.w);
  }
});

Deno.test("PageLogicTest.testPartOfACompany", () => {
  const data = new Data();
  const level: Json[] = call(data, "levelMembers", "$D", "REVENUE_REGION", "0", 0);
  assertEquals(ints(level, "idx").sort((a, b) => a - b), [3, 5]);
  for (const m of level) {
    const i = m.idx;
    const factor = i === 3 ? 0.25 : 1.0;
    assertAlmostEquals(m.w, data.total(i) * factor, 1e-6);
    assertAlmostEquals(m.d, data.direct[i] / data.total(i), 1e-12);
  }
  assertEquals(level[0].idx, 5);
});

Deno.test("PageLogicTest.testLevelThatDoesNotExist", () => {
  const data = new Data();
  assertEquals(call(data, "levelMembers", "$D", "SECTOR", "99", 0), null);
  assertEquals(call(data, "levelMembers", "$D", "SECTOR", "all", 1), null);
  assertEquals(call(data, "levelMembers", "$D", "COMPANY", "3", 0), null);
  assertEquals(call(data, "levelMembers", "$D", "COMPANY", "all", 0), null);
});

Deno.test("PageLogicTest.testMergedLevels", () => {
  const data = new Data();
  let sum = 0;
  const members: Json[] = [];
  for (let i = 0; i < COMPANIES; i++) {
    if (data.total(i) <= 0) continue;
    sum += data.total(i);
    members.push({ w: data.total(i), d: data.direct[i] / data.total(i), i });
  }
  const merged = call(data, "merge", members, AREA / sum, MIN_AREA);
  const others = ints(merged.others, "i");
  assertFalse(others.length === 0);
  assert(others.length < COMPANIES - 1);

  const one: Json[] = call(data, "levelMembers", "$D", "COMPANY", "all", 1);
  assertEquals(ints(one, "idx"), others);

  const two = ints(call(data, "levelMembers", "$D", "COMPANY", "all", 2), "idx");
  assertFalse(two.length === 0);
  assert(two.length < others.length);
  assert(two.every((x) => others.includes(x)));

  assertEquals(call(data, "levelMembers", "$D", "COMPANY", "all", 40), null);
});

function equalMembers(count: number, firstIndex: number): Json[] {
  return Array.from({ length: count }, (_, i) => ({ w: 1, d: 0.5, i: firstIndex + i }));
}

Deno.test("PageLogicTest.testExploredLevelShowsMembersUntilHalfIsMerged", () => {
  const data = new Data();
  const members = equalMembers(2800, 0);
  const first = call(data, "merge", members, AREA / 2800, MIN_AREA, true);
  assertEquals(first.shown.length, 1400);
  assertEquals(first.others.length, 1400);

  // the merged rest is the next level: everything fits and nothing is merged
  const next = call(data, "merge", first.others, AREA / 1400, MIN_AREA, true);
  assertEquals(next.shown.length, 1400);
  assertEquals(next.others.length, 0);
});

Deno.test("PageLogicTest.testExploredLevelShowsAtMostThreeThousandMembers", () => {
  const data = new Data();
  const level = call(data, "merge", equalMembers(7000, 0), AREA / 7000, MIN_AREA, true);
  assertEquals(level.shown.length, 3000);
  assertEquals(level.others.length, 4000);
});

Deno.test("PageLogicTest.testExploredLevelWithSmallRestIsUnchanged", () => {
  const data = new Data();
  const members: Json[] = [];
  for (let i = 0; i < 40; i++) members.push({ w: i < 10 ? 100 : 1, d: 0.5, i });
  const scale = AREA / 1030;
  const plain = call(data, "merge", members, scale, 300);
  assertEquals(plain.others.length, 30);
  assertEquals(call(data, "merge", members, scale, 300, true), plain);
});

Deno.test("PageLogicTest.testCrumbs", () => {
  const data = new Data();
  const names = (crumbs: Json[]) => crumbs.map((c) => c.name);
  const assertLevel = (crumb: Json, key: string, depth: number) => {
    assertNotEquals(crumb.level, null);
    assertEquals(crumb.level.key, key);
    assertEquals(crumb.level.depth, depth);
  };
  const all: Json[] = call(data, "crumbs", "all", 2, null);
  assertEquals(names(all), ["All", "Smaller companies", "Smaller companies (2)"]);
  assertEquals(all[0].level, null);
  assertLevel(all[1], "all", 1);
  assertLevel(all[2], "all", 2);

  const group: Json[] = call(data, "crumbs", "3", 1, "Synthetic Sector");
  assertEquals(names(group), ["All", "Synthetic Sector", "Smaller companies"]);
  assertEquals(group[0].level, null);
  assertLevel(group[1], "3", 0);
  assertLevel(group[2], "3", 1);
});

Deno.test("PageLogicTest.testSearch", () => {
  const data = new Data();
  assertEquals(call(data, "search", "$D", "zebra"), [ZEBRA]);
  assertEquals(call(data, "search", "$D", "ZEBRA"), [ZEBRA]);

  // "company 01" matches the names 010 to 019
  assertEquals(call(data, "search", "$D", "Company 01"), [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);

  assertEquals(call(data, "search", "$D", "no such company"), []);
  assertEquals(call(data, "search", "$D", ""), []);
  assertEquals(call(data, "search", "$D", "   "), []);
});
