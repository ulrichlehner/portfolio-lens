// Port of PageSmokeTest: renders a page from synthetic data and checks its structure (breakdown-view spec). The Java test
// parses every SVG with an XML parser (`test/support/xml_check.ts` checks the same well-formedness here) and checks the
// syntax of the inline script with `node --check` (here `new Function` compiles it without running it).
import { assert, assertEquals, assertFalse } from "@std/assert";
import type { HttpGet } from "../../src/http/http_get.ts";
import { FILE_ID } from "../support/fake_pp_server.ts";
import { readFixture } from "../support/fixtures.ts";
import { occurrences, runPage } from "../support/page_run.ts";
import { json } from "../support/recording_http.ts";
import { SyntheticProviders } from "../support/synthetic_providers.ts";
import { TempFolder } from "../support/temp_folder.ts";
import { assertWellFormed } from "../support/xml_check.ts";
import { stripTags } from "../support/html_text.ts";

const TOKEN = "synthetic-pp-token";
const KEY = "synthetic-provider-key";
const HOSTILE = 'Synthetic <script>alert(1)</script> & "Co"';

function render(
  temp: TempFolder,
  extra: Record<string, string> = {},
  http: HttpGet = new SyntheticProviders().get,
): Promise<string> {
  return runPage(temp, {
    token: TOKEN,
    key: KEY,
    extra,
    http,
    setup: (pp) => {
      const hostile = HOSTILE.replaceAll('"', '\\"');
      pp.answer(
        `/v1/files/${FILE_ID}/holdings`,
        200,
        readFixture("pp/holdings.json").replaceAll("Synthetic German Share", hostile),
      );
      pp.answer(
        `/v1/files/${FILE_ID}/instruments`,
        200,
        readFixture("pp/instruments.json").replaceAll("Synthetic German Share", hostile),
      );
    },
  });
}

/** The style sheet of the page. */
const css = (page: string): string => page.substring(page.indexOf("<style>") + 7, page.indexOf("</style>"));

/** The text of a section: from its opening tag to the next top-level section or the end of the page. */
function section(page: string, id: string): string {
  const start = page.indexOf(`<section id="${id}"`);
  assert(start >= 0, "section " + id);
  const next = page.indexOf('<section id="', start + 1);
  return page.substring(start, next < 0 ? page.length : next);
}

const GROUPINGS = ["COMPANY", "COUNTRY", "REGION", "SECTOR", "INDUSTRY", "CURRENCY", "REVENUE_REGION"];

function assertStructure(page: string): void {
  // a. no overlap figure in the chart pane; one in the Funds section
  const overlap = 'data-chart="overlap"';
  const paneStart = page.indexOf('<div class="chart-pane"');
  const tablePane = page.indexOf('<div class="table-pane"');
  assert(paneStart >= 0 && tablePane > paneStart);
  assertFalse(page.substring(paneStart, tablePane).includes(overlap), "no overlap figure in the chart pane");
  assertEquals(occurrences(page, `<figure class="chart funds-overlap" ${overlap}`), 1, "one overlap figure");
  const fundsSection = section(page, "funds");
  assertEquals(
    occurrences(fundsSection, `<figure class="chart funds-overlap" ${overlap}`) +
      occurrences(fundsSection, "At least two decomposed funds are needed"),
    1,
    "the Funds section holds one overlap figure or the message",
  );

  // b. per grouping one treemap, one bars figure and one view; only COMPANY is visible
  for (const grouping of GROUPINGS) {
    const hidden = grouping === "COMPANY" ? ">" : " hidden>";
    for (const kind of ["treemap", "bars"]) {
      const figure = `<figure class="chart" data-chart="${kind}" data-grouping="${grouping}"`;
      assertEquals(occurrences(page, figure), 1, `${kind} figure of ${grouping}`);
      assert(page.includes(figure + hidden), `${kind} figure of ${grouping} visibility`);
    }
    const views = [...page.matchAll(new RegExp(`<section class="view" id="view-${grouping}"[^>]*>`, "g"))];
    assertEquals(views.length, 1, "one view of " + grouping);
    assertEquals(
      views[0][0].endsWith(" hidden>") ? 1 : 0,
      grouping === "COMPANY" ? 0 : 1,
      "view visibility of " + grouping,
    );
  }
  assertEquals(occurrences(page, '<section class="view"'), GROUPINGS.length);

  // c. treemap and bars of the Company grouping have the same box
  const treemapBox = /<svg class="treemap" data-grouping="COMPANY" viewBox="([^"]*)"/.exec(page);
  const barsBox =
    /<figure class="chart" data-chart="bars" data-grouping="COMPANY"[\s\S]*?<svg class="bars" viewBox="([^"]*)"/
      .exec(page);
  assert(treemapBox != null && barsBox != null, "both Company charts are drawn");
  assertEquals(barsBox[1], treemapBox[1]);
  assertEquals(treemapBox[1], "0 0 640 380");

  // d. all breakdown tables have the same head cell classes
  let first: string | null = null;
  let tables = 0;
  for (const head of page.matchAll(/<table class="breakdown"[^>]*><thead>([\s\S]*?)<\/thead>/g)) {
    tables++;
    const sequence = [...head[1].matchAll(/<th class="([^"]*)"/g)].map((m) => m[1]).join("|");
    if (first == null) first = sequence;
    assertEquals(sequence, first);
    const text = stripTags(head[1], "|").replace(/\|+/g, "|");
    assert(text.includes("|Held directly|Through funds|Total|Share|"), text);
  }
  assertEquals(tables, GROUPINGS.length);
  assertEquals(first, "rank|name|num|num|num|num share");
  assertFalse(
    page.includes("Resolved") || page.includes("Indirect") || page.includes("Funds broken down"),
    "the old terms do not occur",
  );

  // e. every company block has a detail row with the contributions
  let companies = 0;
  for (const block of page.matchAll(/<tbody class="block company"[\s\S]*?<\/tbody>/g)) {
    companies++;
    assert(block[0].includes('<tr class="detail">'), "detail row");
    assert(block[0].includes('<ul class="contrib sums">'), "contributions list");
    assert(block[0].indexOf('<tr class="detail">') < block[0].indexOf('<ul class="contrib sums">'));
  }
  assert(companies > 0, "company blocks");

  // f. a grouped treemap has one zoom overlay per group, the Company treemap none
  let grouped = 0;
  for (const map of page.matchAll(/<svg class="treemap" data-grouping="([A-Z_]+)"[\s\S]*?<\/svg>/g)) {
    const groups = occurrences(map[0], 'class="tm-group"');
    const zooms = occurrences(map[0], 'class="tm-zoom"');
    if (map[1] === "COMPANY") assertEquals(zooms, 0, "no overlays in the Company treemap");
    else if (groups > 0) {
      grouped++;
      assertEquals(zooms, groups, "overlays of " + map[1]);
    }
  }
  assert(grouped > 0, "at least one grouped treemap");

  // g. the chart tabs: treemap and bars only
  for (const tab of ["treemap", "bars"]) {
    assert(page.includes(`role="tab" id="tab-${tab}" data-chart="${tab}"`), tab);
  }
  assertEquals(occurrences(page.substring(paneStart, tablePane), 'role="tab"'), 2, "two tab buttons");

  // h. explanations and the rows of the data status
  assert(page.includes('<details class="hint">'));
  const funds = page.indexOf('<table class="funds"');
  assert(funds >= 0, "fund table");
  const fundTable = page.substring(funds, page.indexOf("</table>", funds));
  assert(fundTable.includes('title="') && fundTable.includes('<tr class="detail">'));

  // i. stable layout
  assert(page.includes("table-layout:fixed"));
  assert(page.includes("scrollbar-gutter:stable"));
}

Deno.test("PageSmokeTest.testPageStructure", async () => {
  using temp = new TempFolder();
  const page = await render(temp);

  // every SVG is well-formed XML
  let count = 0;
  for (const svg of page.matchAll(/<svg[\s\S]*?<\/svg>/g)) {
    count++;
    assertWellFormed(svg[0].replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'));
  }
  assert(count >= 14, "coverage bar and two charts per grouping (7 groupings), plus the overlap matrix: " + count);

  // values are escaped
  assertFalse(page.includes("<script>alert(1)</script>"));
  assert(page.includes("Synthetic &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Co&quot;"));

  // nothing is loaded from the network
  assertFalse(/(src|href)="(https?:)?\/\//.test(page));
  assertFalse(page.includes("@import") || page.includes("url("));
  assertEquals(page.split("<script").length - 1, 3, "the js class script, the data block and the main script");

  // no secrets or paths
  assertFalse(page.includes(TOKEN));
  assertFalse(page.includes(KEY));
  assertFalse(page.includes(temp.root));
  assertFalse(page.includes("/synthetic/path"));

  // without scripts the Company grouping is visible and the others hidden
  assert(page.includes('id="view-COMPANY" data-grouping="COMPANY" data-title="Breakdown by Company">'));
  assert(page.includes('id="view-SECTOR" data-grouping="SECTOR" data-title="Breakdown by Sector" hidden>'));
  // the heading follows the grouping: the script takes it from the embedded data
  assert(page.includes('<h1 id="heading">Breakdown by Company</h1>'));
  assert(page.includes('"COUNTRY":"Breakdown by Country (headquarters)"'));
  // tile colour legend: green held directly to blue through funds, swatches under the bars
  assert(
    page.includes(
      '<span class="legend-caption">Tile color:</span> Held directly <span class="gradient"></span>' +
        " Through funds",
    ),
  );
  // the colours come from the tokens only: no hex value in the legend or on a tile
  assert(
    page.includes(".chart-legend .gradient{background:linear-gradient(to right,var(--c-direct),var(--c-indirect))}"),
  );
  assert(page.includes('<span class="legend-caption">Bar color:</span>'));
  assert(page.includes('class="tm-tile" style="--d:'));
  assertFalse(page.includes('class="tm-tile" fill="'));
  const overlapStart = page.indexOf('<figure class="chart funds-overlap" data-chart="overlap"');
  const overlap = page.substring(overlapStart, page.indexOf("</figure>", overlapStart));
  assertFalse(overlap.includes("legend-caption"), "no colour legend for the overlap matrix");
  assertFalse(overlap.substring(0, overlap.indexOf(">")).includes("hidden"), "the overlap figure is never hidden");
  // same-coloured tiles are separated by a stroke
  assert(page.includes("stroke:var(--bg);stroke-width:1;vector-effect:non-scaling-stroke"));
  assert(page.includes('<select id="grouping" disabled>'));

  // generation time, staleness slot, data status collapsed on load, dark palette
  assert(page.includes('<time id="generated" datetime="2026-07-20T08:00:00Z">'));
  assert(page.includes('id="stale" class="stale" hidden'));
  assert(page.includes('<details id="data-status">'));
  assert(page.includes("@media (prefers-color-scheme:dark)"));
  assertFalse(page.includes("Market classification"));

  assertStructure(page);

  // the inline script parses (compiled, not run)
  const script = page.substring(page.lastIndexOf("<script>") + "<script>".length, page.lastIndexOf("</script>"));
  new Function(script);
});

Deno.test("PageSmokeTest.testTopBarHoldsTheViewTabsAndNothingOfOneView", async () => {
  using temp = new TempFolder();
  const page = await render(temp);
  const header = page.substring(page.indexOf("<header"), page.indexOf("</header>"));
  assert(
    new RegExp(
      '<h1 id="heading">[^<]*</h1><nav class="sections"[^>]*>(<a [^>]*>[^<]*(<span[^>]*>[^<]*</span>)?</a>)+</nav>' +
        '(<a id="newpage" class="newpage" href="index.html">New page</a>)?<div class="guide needs-js">',
    ).test(header),
    "the view tabs follow the heading and end the bar line",
  );
  // controls of one view are in its toolbar (design D9), not in the bar
  assertFalse(header.includes("<select") || header.includes('type="search"') || header.includes("perf-tabs"), header);
  const exposure = section(page, "exposure");
  const toolbar = exposure.substring(
    exposure.indexOf('<div class="toolbar'),
    exposure.indexOf("</div>", exposure.indexOf('<div class="toolbar')),
  );
  assert(
    toolbar.includes('<select id="grouping" disabled>') && toolbar.includes('id="search"') &&
      toolbar.includes('<label for="grouping">'),
    toolbar,
  );
  // the toolbar comes right after the heading of its view and its "How to read" note, and needs the script
  assert(
    /<\/h2>\n<details class="howto" data-howto="exposure">[\s\S]*?<\/details><div class="toolbar needs-js">/.test(
      exposure,
    ),
  );
});

Deno.test("PageSmokeTest.testSectionsAndNavigation", async () => {
  using temp = new TempFolder();
  const page = await render(temp);
  const order = ["overview", "performance", "strategy", "review", "exposure", "funds", "quality"];
  let at = -1;
  for (const id of order) {
    const next = page.indexOf(`<section id="${id}" class="page-section"><h2>`);
    assert(next > at, "order of the seven views at " + id);
    at = next;
  }
  assertEquals(occurrences(page, 'class="page-section"'), order.length);
  // the guide's welcome card and "How to read" note follow the heading (change add-page-guide)
  assert(/<h2>Overview<\/h2><div id="guide-welcome"[\s\S]*?<\/details>\n<div id="overview-body">/.test(page));
  const nav = /<nav class="sections"[^>]*>([\s\S]*?)<\/nav>/.exec(page);
  assert(nav != null);
  // the tabs are links to the headings, so they work without scripts
  const ids: string[] = [];
  for (const link of nav[1].matchAll(/<a href="#([a-z]+)" data-view="\1">/g)) {
    ids.push(link[1]);
    assert(page.includes(`<section id="${link[1]}"`), "target of " + link[1]);
  }
  assertEquals(ids, order);
  assert(
    /^[\s\S]*Overview[\s\S]*Performance[\s\S]*Signals[\s\S]*Breakdown[\s\S]*Funds[\s\S]*Data quality[\s\S]*$/.test(
      nav[1],
    ),
    nav[1],
  );
  // the Signals tab shows the number of signals that fired as a badge; the address id stays "review"
  const signals = occurrences(section(page, "review"), '<details class="signal"');
  assert(signals > 0);
  assert(
    nav[1].includes(
      `<a href="#review" data-view="review">Signals<span class="count" title="${signals} signals">${signals}</span></a>`,
    ),
    nav[1],
  );
  assertEquals(occurrences(nav[1], 'class="count"'), 1);
});

Deno.test("PageSmokeTest.testPageWithoutScriptsShowsEveryView", async () => {
  using temp = new TempFolder();
  const page = await render(temp);
  // the root element gets its view and the js class from the script only
  assert(page.startsWith('<!doctype html>\n<html lang="en">'));
  const noScript = page.replace(/<script[\s\S]*?<\/script>/g, "");
  assertFalse(noScript.includes('data-view="overview"></html') || noScript.includes('<html lang="en" '));
  for (const id of ["overview", "performance", "strategy", "review", "exposure", "funds", "quality"]) {
    assert(noScript.includes(`<section id="${id}" class="page-section">`), id);
  }
  // no section is hidden or switched off by the markup; the style hides views only when a script has set one
  assertFalse(/<section id="(overview|performance|review|exposure|funds|quality)"[^>]*(hidden|current)/.test(noScript));
  const sheet = css(page);
  assert(sheet.includes("html[data-view] .page-section:not(.current)"));
  // without the js class nothing hides a view
  assertFalse(
    /(^|\})[^{}]*page-section[^{}]*\{display:none/.test(
      sheet.replace(
        "html[data-view] .page-section:not(.current),.js:not([data-view]) .page-section:not(#overview){display:none}",
        "",
      ),
    ),
  );
  // the toolbars need the script, the tabs do not
  assertEquals(
    occurrences(noScript, 'class="toolbar needs-js"'),
    1,
    "the Exposure toolbar; this page has no performance",
  );
  assert(sheet.includes("html:not(.js) .needs-js{display:none}"));
});

Deno.test("PageSmokeTest.testStyleKeepsTheLayoutStable", async () => {
  using temp = new TempFolder();
  const sheet = css(await render(temp));
  assert(sheet.includes("html{scrollbar-gutter:stable}"));
  assert(sheet.includes("table,.summary dd{font-variant-numeric:tabular-nums}"));
  assert(sheet.includes("table.perf{table-layout:fixed;"));
  assertFalse(sheet.includes("table-layout:auto"));
  // the column widths are tokens in ch, resolved at the header
  for (const token of ["--w-name", "--w-amt", "--w-pct", "--w-pp", "--w-date", "--w-chips"]) {
    assert(sheet.includes(token + ":"), token);
  }
  assert(sheet.includes("table.perf th.amt{width:var(--w-amt)}"));
  // the rules of the views, toolbars and tabs use tokens only
  let checked = 0;
  for (
    const rule of sheet.matchAll(/(\.toolbar[^{]*|\.sections[^{]*|\.stack[^{]*|td \.chip[^{]*|\.nm[^{]*)\{([^}]*)\}/g)
  ) {
    checked++;
    assertFalse(/#[0-9a-fA-F]{3}|rgb|hsl|box-shadow/.test(rule[2]), rule[0]);
    assertFalse(/border-radius:\d/.test(rule[2]), rule[0]);
  }
  assert(checked > 8, "rules checked " + checked);
  // every colour token has a dark value where it has a light one (the page defines --accent for both)
  assert(sheet.includes("--accent:#2563a8") && sheet.includes("--accent:#8db8f2"));
});

Deno.test("PageSmokeTest.testDataQualityLineAndMark", async () => {
  using temp = new TempFolder();
  const page = await render(temp);
  const line = /<a class="chip quality-line([^"]*)" href="#quality"[^>]*>([\s\S]*?)<\/a>/.exec(page);
  assert(line != null);
  // the Overview and the Exposure summary each lead to the Data quality view
  assertEquals(occurrences(page, "quality-line"), 2);
  assert(line[2].includes("<span>Looked through 93.25% · 2 of 2 funds</span>"), line[2]);
  // the synthetic portfolio keeps an unresolved value, which is the first problem
  assertEquals(line[1], " attention");
  assert(line[2].includes("Unresolved value: "), line[2]);

  // the largest company is above 10 percent and carries the mark in its card
  const card = /<dt>Largest company<\/dt><dd>([\s\S]*?)<\/dd>/.exec(page);
  assert(card != null);
  assert(card[1].startsWith('<span class="card-mark">'), card[1]);
  assertEquals(occurrences(section(page, "exposure"), 'class="card-mark"'), 1);
});

/** Answers the fund compositions of the provider with a server error. */
function failEtfHoldings(): HttpGet {
  const delegate = new SyntheticProviders();
  return (uri, headers) =>
    new URL(uri).pathname.startsWith("/api/1/etf/holdings/")
      ? Promise.resolve(json(500, ""))
      : delegate.get(uri, headers);
}

Deno.test("PageSmokeTest.testFailedLookupRaisesAttentionWithItsText", async () => {
  using temp = new TempFolder();
  const page = await render(temp, {}, failEtfHoldings());
  const line = /<a class="chip quality-line([^"]*)" href="#quality"[^>]*>([\s\S]*?)<\/a>/.exec(page);
  assert(line != null);
  assertEquals(line[1], " attention");
  assert(line[2].includes("<span>&#9888;</span>"), line[2]);
});

Deno.test("PageSmokeTest.testFundsAreListedOnceAndNotInTheDataStatus", async () => {
  using temp = new TempFolder();
  const page = await render(temp);
  const funds = section(page, "funds");
  const names = [...funds.matchAll(/<tbody><tr class="top"[\s\S]*?<summary>([^<]*)<\/summary>/g)].map((m) => m[1]);
  assertEquals(names.length, 2, names.toString());
  assertEquals(occurrences(funds, '<tbody><tr class="top"'), 2);
  for (const name of names) assertEquals(occurrences(funds, `>${name}</summary>`), 1, name);
  assert(funds.includes('<tr class="detail"') && funds.includes('colspan="8"'));
  assert(funds.includes('<th class="chips">Signals</th>') && occurrences(funds, '<td class="chips">') === 2);

  // the data status lists no fund row and no fund table
  const quality = section(page, "quality");
  const statusStart = quality.indexOf('<details id="data-status">');
  const statusEnd = quality.indexOf("<script", statusStart);
  const status = quality.substring(statusStart, statusEnd < 0 ? quality.length : statusEnd);
  for (const name of names) assertFalse(status.includes(name), "no fund row of " + name);
  assertFalse(status.includes('<table class="funds"'));
  assertEquals(occurrences(status, "<table"), occurrences(status, '<table class="securities"'));

  // coverage and notices come after the Funds section
  const fundsAt = page.indexOf('<section id="funds"');
  assert(page.indexOf('<section class="coverage">') > fundsAt);
  assert(page.indexOf('<ul class="notices">') > fundsAt);
  assertEquals(occurrences(page, '<section class="coverage">'), 1);
  assertEquals(occurrences(page, '<ul class="notices">'), 1);
});

Deno.test("PageSmokeTest.testFundsTableColumnsMatchAndTheNameKeepsAWidth", async () => {
  using temp = new TempFolder();
  const page = await render(temp);
  const funds = section(page, "funds");
  const table = funds.substring(
    funds.indexOf('<table class="funds"'),
    funds.indexOf("</table>", funds.indexOf('<table class="funds"')),
  );
  const columns = occurrences(table.substring(0, table.indexOf("</thead>")), "<th ");
  assertEquals(columns, 8);
  let checked = 0;
  for (const row of table.matchAll(/<tr class="top"[\s\S]*?<\/tr>/g)) {
    checked++;
    assertEquals((row[0].match(/<td[ >]/g) ?? []).length, columns, row[0]);
  }
  assertEquals(checked, 2);
  assertEquals(occurrences(table, `<tr class="detail"><td colspan="${columns}"`), checked);

  // the other columns have fixed widths; the minimum width of the table leaves room for the name
  const sheet = css(page);
  assert(funds.includes('<div class="perf-scroll"><table class="funds">'));
  assert(sheet.includes("table.funds{min-width:78em}"));
  assertFalse(sheet.includes("table.funds th.state{width:24%}"));
  assert(sheet.includes("table.funds tr.top>td:first-child,table.funds td:first-child summary{white-space:nowrap;"));
});
