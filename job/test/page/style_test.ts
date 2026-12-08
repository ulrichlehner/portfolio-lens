// Port of StyleTest: the data colour tokens and the rules of the style sheet. The digest of the whole style sheet is
// checked in java_page_vectors_test.ts. `testTouchScreens` also asserts two strings of `Script.JS`, which are in the part
// of the script before the guide's (`JS_WITHOUT_GUIDE`).
import { assert, assertEquals, assertFalse } from "@std/assert";
import { JS_WITHOUT_GUIDE } from "../../src/page/script.ts";
import { CSS } from "../../src/page/style.ts";

const DARK_START = "@media (prefers-color-scheme:dark){:root{";

/** The body of the first :root block, which holds the light values. */
function light(): string {
  const start = CSS.indexOf(":root{");
  const end = CSS.indexOf("}", start);
  return CSS.substring(start, end);
}

/** The body of the :root block inside the dark media query. */
function dark(): string {
  const start = CSS.indexOf(DARK_START);
  assert(start >= 0);
  const end = CSS.indexOf("}}", start);
  return CSS.substring(start, end);
}

const quote = (text: string) => text.replace(/[\\^$.*+?()[\]{}|-]/g, "\\$&");

const TOKENS = ["--c-pos", "--c-neg", "--c-bench", "--c-share", "--c-share-2", "--c-cost", "--hover"];

Deno.test("StyleTest.testDataColoursHaveALightAndADarkValue", () => {
  for (const token of TOKENS) {
    const value = new RegExp(quote(token) + ":#[0-9a-fA-F]{6}");
    assert(value.test(light()), token + " light");
    assert(value.test(dark()), token + " dark");
  }
});

Deno.test("StyleTest.testDarkValuesDifferFromLightValues", () => {
  for (const token of TOKENS) {
    const m = new RegExp(quote(token) + ":(#[0-9a-fA-F]{6})");
    const l = m.exec(light());
    const d = m.exec(dark());
    assert(l != null && d != null);
    assertFalse(l[1].toLowerCase() === d[1].toLowerCase(), token);
  }
});

Deno.test("StyleTest.testNoColourLiteralOutsideTheTokenBlocks", () => {
  let css = CSS.replaceAll(light() + "}", "");
  css = css.replaceAll(dark() + "}}", "");
  assertEquals(CSS.length - light().length - 1 - dark().length - 2, css.length);
  const hex = /#[0-9a-fA-F]{3,6}\b|\b(rgba?|hsla?)\(/g;
  const found: string[] = [];
  for (const m of css.matchAll(hex)) found.push(css.substring(Math.max(0, m.index - 30), m.index + m[0].length));
  assertEquals(found, []);
});

Deno.test("StyleTest.testOneDisclosureControlWithoutTextTriangles", () => {
  // the text triangles and the browser marker are gone; one chevron serves tables, status lists and Review rows
  assertFalse(CSS.includes("25B6") || CSS.includes("25BC"));
  for (
    const selector of [
      "td>details>summary::before",
      ".toggle::before",
      ".status details:not(.hint)>summary::before",
      ".sigs>details>summary::after",
    ]
  ) assert(CSS.includes(selector), selector);
  assert(CSS.includes("border:solid var(--muted);border-width:0 1.5px 1.5px 0"));
  assert(CSS.includes(".sigs>details>summary:hover{background-color:var(--hover)}"));
  assert(CSS.includes("@media (prefers-reduced-motion:reduce)"));
  // hover and focus use tokens: the focus ring is the page's one ring in the accent colour
  assert(CSS.includes(":focus-visible{outline:2px solid var(--accent)"));
});

Deno.test("StyleTest.testTileLinesLeadFromLabelToCount", () => {
  // a dotted leader between the label and its count, as a pseudo-element, so a line adds no element
  assert(CSS.includes('.tile .k::before{content:"";order:1;flex:1;'));
  assert(CSS.includes("border-bottom:1px dotted var(--line)"));
  assert(CSS.includes('.tile .k[data-n="0"]::after{color:var(--muted)}'));
});

Deno.test("StyleTest.testInfoHintGetsNoDisclosureChevron", () => {
  // an info hint inside a status line opens a popover; the status chevron must not match it
  assertFalse(CSS.includes(".status details>summary"));
  assertFalse(CSS.includes(".status details[open]>summary"));
});

Deno.test("StyleTest.testChipsAndFixedTableHeadersAreNotCut", () => {
  // a chip shows its whole label (the server shows only the chips that fit); headers of the fixed tables wrap
  assertFalse(/td \.chip\{[^}]*(max-width|ellipsis)/.test(CSS));
  assert(CSS.includes("table.perf th{white-space:normal;overflow:visible;"));
});

Deno.test("StyleTest.testHoverRowsBetweenLinesAreFlat", () => {
  // a Review row sits between separator lines, so its hover background has square corners
  assertFalse(/\.sigs>details>summary\{[^}]*border-radius/.test(CSS));
});

Deno.test("StyleTest.testOverlapTextHasAContrastColourOnDarkCells", () => {
  const value = /--mx-on:#[0-9a-fA-F]{6}/;
  assert(value.test(light()));
  assert(value.test(dark()));
  assert(CSS.includes(".mx-text.on,.mx-detail.on{fill:var(--mx-on);stroke:none}"));
});

Deno.test("StyleTest.testFourFontSizesForHtmlText", () => {
  // four size tokens; every size of HTML text uses one of them, chart text inside the SVGs keeps chart units
  for (const token of ["--fs-s:12px", "--fs-m:14px", "--fs-l:17px", "--fs-xl:22px"]) {
    assert(light().includes(token), token);
  }
  const chartRules = /\.(tm-label|bar-label|mx-text|mx-detail)[^{]*\{[^}]*\}/g;
  const css = CSS.replaceAll(light(), "").replace(chartRules, "");
  const others = new Set<string>();
  for (const size of css.matchAll(/font-size:([^;}]+)/g)) {
    if (!/^(var\(--fs-(s|m|l|xl)\)|0)$/.test(size[1])) others.add(size[1]);
  }
  assertEquals([...others], []);
  assertFalse(/font:\s*\d+px/.test(css));
});

Deno.test("StyleTest.testSpacingTokensAndCards", () => {
  for (const token of ["--sp-1:4px", "--sp-2:8px", "--sp-3:16px", "--sp-4:32px"]) {
    assert(light().includes(token), token);
  }
  // sections of Overview, Performance, Funds and Data quality are cards
  assert(
    CSS.includes(
      ".perf-block,#funds>.perf-scroll,figure.funds-overlap,#quality>.coverage,#quality>.status,.lead{" +
        "margin:var(--sp-3) 0 0;padding:var(--sp-3);background:var(--panel);border:1px solid var(--line);border-radius:var(--r-l)}",
    ),
  );
});

Deno.test("StyleTest.testReviewRowsAndTallExposureAndOverlap", () => {
  // the value follows the subject and the chart takes the rest; opened rows keep their line breaks
  assert(CSS.includes("grid-template-columns:minmax(14em,26em) var(--w-pct) minmax(300px,1fr) 16px"));
  assert(CSS.includes("color:var(--muted);white-space:pre-line}"));
  assert(CSS.includes(".sigs>details>summary{align-items:baseline;"));
  // a tall window shows both Exposure charts without tabs
  assert(CSS.includes("@media (min-height:960px) and (min-width:1100px){.js .chart-pane .tabs{display:none}"));
  // the overlap matrix keeps its own aspect, so its labels keep their size
  assert(CSS.includes(".funds-overlap .chart-box{aspect-ratio:auto}"));
});

Deno.test("StyleTest.testOneTabDesignAndTheSignalBadge", () => {
  // every tab row shares one rule: no padding or pill, the accent underline and text colour, one weight
  assert(CSS.includes(".sections a,.tabs button{display:inline-flex;"));
  assert(CSS.includes("padding:0;font:inherit;font-weight:400;"));
  assert(
    CSS.includes(
      ".sections a[aria-selected=true],.tabs button[aria-selected=true]{color:var(--fg);border-bottom-color:var(--accent)}",
    ),
  );
  assertFalse(/\.tabs button\[aria-selected=true\]\{[^}]*font-weight/.test(CSS));
  assertFalse(/\.sections a(:hover|\[aria-selected=true\])\{[^}]*background/.test(CSS));
  // the count is a badge in the accent colour with a contrast token in light and dark
  const token = /--on-accent:#[0-9a-fA-F]{6}/;
  assert(token.test(light()) && token.test(dark()));
  assert(CSS.includes("border-radius:var(--r-pill);background:var(--accent);color:var(--on-accent)"));
});

Deno.test("StyleTest.testPairedCardsHaveEqualHeight", () => {
  // cards side by side form a grid row of equal height
  assert(
    CSS.includes(
      ".ov-pair{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--sp-3);margin-top:var(--sp-3);align-items:stretch}",
    ),
  );
});

function luminance(hex: string): number {
  const c = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const v = parseInt(hex.substring(1 + 2 * i, 3 + 2 * i), 16) / 255.0;
    c[i] = v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function token(block: string, name: string): string {
  const m = new RegExp(quote(name) + ":(#[0-9a-fA-F]{6})").exec(block);
  assert(m != null, name);
  return m[1];
}

function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

Deno.test("StyleTest.testEmphasisLevelsAreReadable", () => {
  // guide "Readable contrast": every text level at least 4.5:1 on the page and the card surface, light and dark
  for (const block of [light(), dark()]) {
    for (const text of ["--fg", "--muted", "--faint"]) {
      for (const surface of ["--bg", "--panel"]) {
        const a = luminance(token(block, text));
        const b = luminance(token(block, surface));
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        assert(ratio >= 4.5, `${text} on ${surface}: ${ratio}`);
      }
    }
  }
  // guide "Emphasis levels": meta lines use the faint level
  for (
    const rule of [
      ".meta{color:var(--faint)",
      ".table-unit{margin:0 0 var(--sp-1);font-size:var(--fs-s);color:var(--faint)",
      ".status-line,.status-explanation{color:var(--faint)",
      "footer{border-top:1px solid var(--line);margin-top:var(--sp-4);padding-top:var(--sp-2);color:var(--faint)",
    ]
  ) assert(CSS.includes(rule), rule);
});

Deno.test("StyleTest.testOneAlignmentLinePerCardWithChevronsInTheGutter", () => {
  // guide "One alignment line per card": no outer cell padding in cards, lists without indent
  assert(CSS.includes(".perf-block table th:first-child,.perf-block table td:first-child,"));
  assert(CSS.includes(".table-pane table td:first-child{padding-left:0}"));
  assert(CSS.includes(".table-pane table td:last-child{padding-right:0}"));
  assert(CSS.includes("ul.signals{margin:0 0 var(--sp-2);padding:0;list-style:none}"));
  // guide "Controls and markers in the gutter": the chevron of a first cell sits left of the line, and a scroll
  // container in a card reaches into the gutter so it does not clip it
  assert(
    CSS.includes(
      "td:first-child>details>summary::before,#quality>.status>details:not(.hint)>summary::before{left:-14px}",
    ),
  );
  assert(CSS.includes(".perf-block .perf-scroll{margin-left:calc(-1 * var(--sp-3));padding-left:var(--sp-3)}"));
});

Deno.test("StyleTest.testStateColoursKeepTheContrastOnTheirTints", () => {
  // guide "State colours": every text level used in the state card keeps 4.5:1 on the state backgrounds, in both
  // themes; faint is not used there, and the neutral levels are replaced by the tinted ones (lead-card-look, D3)
  for (const block of [light(), dark()]) {
    for (const bg of ["--good-bg", "--bad-bg", "--panel"]) {
      for (const fg of ["--good", "--bad"]) {
        const tint = token(block, bg);
        const text = token(block, fg);
        assert(contrast(text, tint) >= 4.5, `${fg} on ${bg}: ${contrast(text, tint)}`);
      }
    }
  }
  // the tinted text levels of each state card on its own tint
  for (const block of [light(), dark()]) {
    for (const state of ["good", "bad"]) {
      for (const level of ["fg", "muted"]) {
        const tint = token(block, `--${state}-bg`);
        const text = token(block, `--${state}-${level}`);
        assert(contrast(text, tint) >= 4.5, `${state}-${level}: ${contrast(text, tint)}`);
      }
    }
  }
});

Deno.test("StyleTest.testLeadCardBoldsTheHeadlineRowAndTheAmounts", () => {
  // change lead-card-look, D5: the eye goes to the verdict, the headline row and the largest drivers
  assert(CSS.includes(".lead-compare tbody tr:not(.alt)>*{font-weight:600}.lead-compare .rate{font-weight:400}"));
  assert(
    CSS.includes(
      ".lead-why li>span:last-child{white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:600}",
    ),
  );
});

Deno.test("StyleTest.testStateCardTintsItsText", () => {
  // guide "State colours": text levels in the state card take the hue of its tint
  assert(CSS.includes(".lead.pos{--fg:var(--good-fg);--muted:var(--good-muted);color:var(--fg)}"));
  assert(CSS.includes(".lead.neg{--fg:var(--bad-fg);--muted:var(--bad-muted);color:var(--fg)}"));
});

Deno.test("StyleTest.testViewTabCountIsNotClipped", () => {
  // change lead-card-layout, D4: the scrolling tab row has room above for the lifted count, and takes it back
  const lift = /\.sections \.count\{[^}]*transform:translateY\(-([0-9]+)px\)/.exec(CSS);
  assert(lift != null);
  const row = /\.sections\{[^}]*overflow-x:auto;[^}]*padding-top:([0-9]+)px;margin-top:-([0-9]+)px/.exec(CSS);
  assert(row != null);
  assert(parseInt(row[1]) >= parseInt(lift[1]));
  assertEquals(row[1], row[2]);
});

Deno.test("StyleTest.testStateCardHasAnOutlineOnItsTint", () => {
  // guide "State colours": the state card keeps the card radius and has the state outline on its tint; faint text
  // in it takes the muted level
  for (const name of ["--good-line", "--bad-line"]) {
    token(light(), name);
    token(dark(), name);
  }
  assert(
    CSS.includes(
      ".lead.pos{background:var(--good-bg);border-color:var(--good-line)}.lead.neg{background:var(--bad-bg);border-color:var(--bad-line)}",
    ),
  );
  const states = CSS.substring(CSS.indexOf(".lead.pos,.lead.neg{"));
  assertFalse(states.substring(0, states.indexOf("}")).includes("border-radius"));
  assert(
    CSS.includes(
      ".lead.pos .vs.alt,.lead.neg .vs.alt,.lead.pos .table-unit,.lead.neg .table-unit{color:var(--muted)}",
    ),
  );
});

Deno.test("StyleTest.testLineColoursAndStripesKeepTheirContrast", () => {
  // change lead-chart-and-gold, D5 and D7: chart lines at 3:1 on the card and both state tints; text at 4.5:1
  // on the row stripe
  for (const block of [light(), dark()]) {
    for (const line of ["--c-port", "--c-gold", "--c-bench"]) {
      for (const surface of ["--panel", "--good-bg", "--bad-bg"]) {
        assert(
          contrast(token(block, line), token(block, surface)) >= 3,
          `${line} on ${surface}: ${contrast(token(block, line), token(block, surface))}`,
        );
      }
    }
    for (const text of ["--fg", "--muted", "--faint", "--good", "--bad"]) {
      assert(contrast(token(block, text), token(block, "--row-alt")) >= 4.5, text + " on --row-alt");
    }
    assertFalse(token(block, "--row-alt").toLowerCase() === token(block, "--hover").toLowerCase());
  }
  // stripes only in tables with more than five data rows, detail, group and total rows not counted
  assert(
    CSS.includes(
      "table.perf:has(>tbody>tr:nth-child(6 of :not(.detail,.group,.total))) tbody>tr:nth-child(even of :not(.detail,.group,.total))>td",
    ),
  );
  // guide "Meaning markers": colour and sign, no icon
  assert(CSS.includes(".up{color:var(--good)}.down{color:var(--bad)}"));
  assertFalse(CSS.includes(".up::before") || CSS.includes('\\25b2"/'));
});

Deno.test("StyleTest.testNarrowScreensKeepThePageWidth", () => {
  // on a phone the lead table puts the row label on its own line and the figures in a grid that never cuts
  // them, and the period tabs scroll sideways like the view tabs instead of widening the page
  const narrow = CSS.substring(CSS.indexOf("@media (max-width:640px){.lead-compare"));
  assert(
    narrow.includes(
      ".lead-compare tr{display:grid;grid-template-columns:minmax(min-content,1fr) minmax(min-content,1fr) auto;",
    ),
  );
  assert(narrow.includes(".lead-compare tbody th{grid-column:1/-1;"));
  assert(
    CSS.includes(
      ".tabs{min-width:0;max-width:100%;overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;scrollbar-width:none;",
    ),
  );
});

Deno.test("StyleTest.testStripesAndHoverKeepTheBars", () => {
  // a bar is the background image of its cell: stripes and hover set only the colour, so the bar stays
  assert(CSS.includes("+tr.detail>td{background-color:var(--row-alt)}"));
  assert(CSS.includes(".sigs>details>summary:hover{background-color:var(--hover)}"));
  assertFalse(CSS.includes("{background:var(--row-alt)}") || CSS.includes("{background:var(--hover)}"));
});

Deno.test("StyleTest.testSpaceAboveHeadings", () => {
  // a signal kind starts a step below the rows before it, and closer below the legend or the group heading
  assert(
    CSS.includes(".review-kind{margin:var(--sp-4) 0 0}.legend+.review-kind,h3+.review-kind{margin-top:var(--sp-3)}"),
  );
  assert(CSS.includes(".perf-period{font-size:var(--fs-m);margin:var(--sp-3) 0 var(--sp-2)}"));
});

Deno.test("StyleTest.testTouchScreens", () => {
  assert(JS_WITHOUT_GUIDE.includes("matches('details.hint')") && JS_WITHOUT_GUIDE.includes("p.style.translate="));
  // rows that scroll sideways do not pan vertically or pass the swipe to the page
  assert(CSS.includes(".sections,.perf-scroll,.sigs{overflow-y:hidden;overscroll-behavior-x:contain}"));
  // touch targets of 40px for tabs and controls and room for them in the top bar; inputs at 17px, so iOS does not
  // zoom in on focus; the info hint at least 24px
  const touch = CSS.substring(CSS.indexOf("@media (pointer:coarse){"));
  assert(
    touch.startsWith(
      "@media (pointer:coarse){:root{--ctl-h:40px;--bar-h:78px}.bar-main{height:42px}" +
        "select,input[type=search]{font-size:var(--fs-l)}",
    ),
  );
  assert(touch.includes(".hint>summary{padding:var(--sp-1) 7px;margin:-4px -4px}"));
  assert(
    touch.includes(
      "@media (pointer:coarse) and (max-width:700px){:root{--bar-h:108px}.bar-main{height:72px}" +
        ".js{--bar-h:78px}.js .bar-main{height:42px}}",
    ),
  );
  // the tab rows fade out at the right edge where more tabs follow
  assert(CSS.includes(".sections,.tabs{padding-right:var(--sp-4);-webkit-mask-image:"));
});
