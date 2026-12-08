// Port of GuideTest: the texts, markup and script logic of the page guide (change add-page-guide), on invented values. The
// script logic runs in Deno (the Java test runs it in Node.js): the text of `LAYOUT` and of the guide script is evaluated
// as the body of a function; the guide script runs without a document, so only its pure functions on `Lens.guide` are there.
import { assert, assertEquals, assertFalse } from "@std/assert";
import * as Guide from "../../src/page/guide.ts";
import * as GuideTexts from "../../src/page/guide_texts.ts";
import { JS as GUIDE_SCRIPT } from "../../src/page/guide_script.ts";
import { LAYOUT } from "../../src/page/script.ts";
import { CSS } from "../../src/page/style.ts";
import * as Views from "../../src/page/views.ts";

// deno-lint-ignore no-explicit-any
type Json = any;

const ADVICE = /\b(buy|buying|sell|selling|should|must)\b|(?<!not )\brecommend/i;

/** The sentences of a text: a split after a full stop, an exclamation or a question mark that a capital follows. */
const sentences = (text: string): number => text.split(/(?<=[.!?])\s+(?=[A-Z])/).length;

function allTexts(): string[] {
  const texts: string[] = [];
  Guide.CONCEPTS.forEach((c) => texts.push(c.text));
  Guide.STEPS.forEach((s) => texts.push(s.text));
  Guide.NEWS.forEach((n) => texts.push(n.text));
  texts.push(
    GuideTexts.HowToOverview,
    GuideTexts.HowToPerformance,
    GuideTexts.HowToStrategy,
    GuideTexts.HowToReview,
    GuideTexts.HowToExposure,
    GuideTexts.HowToFunds,
    GuideTexts.HowToQuality,
    GuideTexts.WelcomeText,
    GuideTexts.ConceptsIntro,
  );
  return texts;
}

Deno.test("GuideTest.testConceptsAreShortAndUnique", () => {
  assertEquals(Guide.CONCEPTS.length, 20);
  const ids = new Set<string>();
  for (const c of Guide.CONCEPTS) {
    assert(!ids.has(c.id), c.id);
    ids.add(c.id);
    assert(/^[a-z-]+$/.test(c.id), c.id);
    assertFalse(c.name.trim() === "");
    assert(sentences(c.text) <= 4, c.id + ": " + sentences(c.text));
  }
  for (const id of ["look-through", "excess-return", "ttwror", "irr", "pp", "overlap", "drawdown"]) {
    assert(ids.has(id), id);
  }
});

Deno.test("GuideTest.testGuideExplainsAndNeverAdvises", () => {
  for (const text of allTexts()) assertFalse(ADVICE.test(text), text);
});

Deno.test("GuideTest.testStepsFollowTheViewsWithOneToThreeEach", () => {
  const order = Views.ALL.map((v) => v.id);
  let last = -1;
  const perView = new Map<string, number>();
  for (const step of Guide.STEPS) {
    assert(sentences(step.text) <= 3, step.title);
    assert(/^(#[a-z-]+|\[data-guide="[a-z-]+"\])$/.test(step.target), step.target);
    if (step.view === "") continue;
    const at = order.indexOf(step.view);
    assert(at >= last, "views in their order: " + step.view);
    last = at;
    perView.set(step.view, (perView.get(step.view) ?? 0) + 1);
  }
  assertEquals(perView.size, order.length, "every view has a step");
  for (const n of perView.values()) assert(n >= 1 && n <= 3);
});

Deno.test("GuideTest.testTermsAreMarkedOncePerTableAndOnlyOnce", () => {
  const html = '<table><thead><tr><th class="num pct" title="Volatility" data-sort="4" tabindex="0">Volatility</th>' +
    "</tr></thead></table><table><tr><th>Volatility</th></tr></table>" +
    '<div class="perf-block" id="perf-risk"><h3>Risk budget<details></details></h3></div>' +
    "<h3>Risk budget</h3>";
  const marked = Guide.markTerms(html);
  // every table gets its mark; the header keeps its sort attributes
  assertEquals(marked.split('data-concept="volatility"').length - 1, 2);
  assert(
    marked.includes(
      'data-sort="4" tabindex="0"><a class="term" href="#concept-volatility"' +
        ' data-concept="volatility">Volatility</a></th>',
    ),
  );
  // a heading term only at its first place
  assertEquals(marked.split('data-concept="risk-budget"').length - 1, 1);
  // marking twice changes nothing
  assertEquals(Guide.markTerms(marked), marked);
});

Deno.test("GuideTest.testNotesAndConceptsAreEscapedAndReadableWithoutScript", () => {
  const note = Guide.howTo("exposure", "Tiles <b>", "A & B");
  assertEquals(
    note,
    '<details class="howto" data-howto="exposure"><summary>How to read this view</summary><p>Tiles' +
      ' &lt;b&gt; <span class="howto-example">On your page: A &amp; B</span></p></details>',
  );
  const concepts = Guide.concepts();
  assert(concepts.startsWith('<section id="concepts" class="concepts"><h2>Concepts</h2>'));
  for (const c of Guide.CONCEPTS) assert(concepts.includes('<div id="concept-' + c.id + '"><dt>'), c.id);
  assert(CSS.includes(".js .concepts{display:none}"));
  assert(Guide.button().startsWith('<div class="guide needs-js">'));
  assert(Guide.welcome().includes('class="guide-welcome needs-js"') && Guide.welcome().includes(" hidden>"));
  assertEquals(Guide.join(["a", "b", "c"]), "a, b and c");
  assertEquals(Guide.afterHeading("<section><h2>X</h2><p>", "N"), "<section><h2>X</h2>N<p>");
});

Deno.test("GuideTest.testGuideTokensHaveALightAndADarkValue", () => {
  const root = CSS.substring(CSS.indexOf(":root{"), CSS.indexOf("}", CSS.indexOf(":root{")));
  const darkStart = CSS.indexOf("@media (prefers-color-scheme:dark){:root{");
  const dark = CSS.substring(darkStart, CSS.indexOf("}}", darkStart));
  for (const token of ["--scrim:", "--ring:"]) {
    assert(root.includes(token), token);
    assert(dark.includes(token), token);
  }
  assert(root.includes("--z-guide:30"));
  assert(CSS.includes("transition:top var(--dur-1) var(--ease)"));
});

// ---- script logic, run in Deno

/** Runs the body after the guide script and returns the object `out` it filled, as JSON. */
function script(body: string): Json {
  const run = new Function(
    LAYOUT + GUIDE_SCRIPT + "\nconst G=Lens.guide;const out={};" + body + "\nreturn JSON.stringify(out);",
  );
  return JSON.parse(run());
}

const text = (value: Json): string => JSON.stringify(value);

Deno.test("GuideTest.testStoredStateHoldsOnlyTheGuideFields", () => {
  const out = script(`
    out.first=G.parse(null);out.broken=G.parse('{oops');
    out.odd=G.parse('{"welcomed":"yes","step":2.5,"seen":7,"holdings":[1]}');
    out.read=G.parse('{"v":1,"welcomed":true,"step":6,"seen":"1.28.0"}');
    out.stored=JSON.parse(G.serialize({welcomed:true,step:6,seen:'1.28.0',value:12345,name:'x'}));
  `);
  assertEquals(text(out.first), '{"welcomed":false,"step":0,"seen":null,"known":[]}');
  assertEquals(out.broken, out.first);
  assertEquals(out.odd, out.first);
  assertEquals(text(out.read), '{"welcomed":true,"step":6,"seen":"1.28.0","known":[]}');
  // no figure or name of the portfolio is stored
  assertEquals(text(out.stored), '{"v":1,"welcomed":true,"step":6,"seen":"1.28.0","known":[]}');
});

Deno.test("GuideTest.testVersionHandOverAndResume", () => {
  const out = script(`
    var h=G.handOver({welcomed:true,step:5,seen:'1.28.0'},'1.29.0');
    out.previous=h.previous;out.seen=h.state.seen;out.first=G.handOver(G.parse(null),'1.29.0').previous;
    out.resume=G.resumeAt({step:5},14);out.done=G.resumeAt({step:0},14);out.stale=G.resumeAt({step:20},14);
    out.label=G.format('Resume the tour at step {0}',6);out.count=G.format('{0} of {1}',4,14);
  `);
  assertEquals(out.previous, "1.28.0");
  assertEquals(out.seen, "1.29.0");
  assertEquals(out.first, null);
  assertEquals(out.resume, 5);
  assertEquals(out.done, 0);
  assertEquals(out.stale, 0, "a stored step beyond the tour starts again");
  assertEquals(out.label, "Resume the tour at step 6");
  assertEquals(out.count, "4 of 14");
});

/** `LocalDate.now()`: the date of today in the local zone. */
function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

Deno.test("GuideTest.testWhatsNewEntriesAreShortDatedAndUnique", () => {
  assertFalse(Guide.NEWS.length === 0);
  const ids = new Set<string>();
  let previous: string | null = null;
  for (const n of Guide.NEWS) {
    assert(!ids.has(n.id) && /^[a-z-]+$/.test(n.id), n.id);
    ids.add(n.id);
    assertFalse(n.added > today(), n.id);
    if (previous != null) assertFalse(n.added > previous, "newest first: " + n.id);
    previous = n.added;
    assert(sentences(n.text) <= 3, n.id);
    assert(/^(#[a-z-]+|\[data-guide="[a-z-]+"\])$/.test(n.target), n.target);
    assert(n.view === "" || Views.ALL.some((v) => v.id === n.view), n.view);
  }
  assert(
    Guide.button().includes('data-guide-action="news" hidden>What&#39;s new</button>') ||
      Guide.button().includes('data-guide-action="news" hidden>What\'s new</button>'),
    Guide.button(),
  );
});

Deno.test("GuideTest.testTheUsualSwingHasAConceptATourNoteAndTheNewestEntry", () => {
  // change add-excess-levels: the lead card words its verdict by level, so the guide explains the usual swing
  // the entry of the switch to the new page came after it (change switch-to-new-page)
  assertEquals(Guide.NEWS[0].id, "new-page");
  assertEquals(Guide.NEWS[0].target, "#newpage");
  const news = Guide.NEWS[1];
  assertEquals(news.id, "excess-levels");
  assertEquals(news.added, "2026-12-07");
  assertEquals(news.target, '[data-guide="lead"]');
  assert(Guide.concept("usual-swing").text.includes("tracking error"));
  const step = Guide.STEPS.find((s) => s.title === "The answer first")!;
  assert(step.text.includes("about level") && step.text.includes("usual swing"), step.text);
  assertFalse(step.text.includes("Green means"), step.text);
  assert(GuideTexts.HowToOverview.includes("usual swing"));
  // the first mention of the usual swing in a lead card leads to its concept
  const marked = Guide.markTerms('<p class="vs level-note">The usual swing of this period is 5.00 pp.</p>');
  assert(
    marked.includes('<a class="term" href="#concept-usual-swing" data-concept="usual-swing">usual swing</a>'),
    marked,
  );
});

Deno.test("GuideTest.testWhatsNewMarksOnlyUnseenRecentEntries", () => {
  const out = script(`
    var news=[{id:'c',added:'2026-07-01',target:'#c'},{id:'b',added:'2026-06-01',target:'#b'},
      {id:'a',added:'2026-05-01',target:'#a'},{id:'old',added:'2025-12-01',target:'#old'},
      {id:'gone',added:'2026-07-02',target:'#gone'}];
    var has=function(t){return t!=='#gone';},ids=news.map(function(n){return n.id;});
    // after an update: a and b seen, c new; an entry older than 180 days and one without its element are not
    out.update=G.unseen(news,['a','b'],'2026-07-20T08:00:00Z',has).map(function(n){return n.id;});
    // first use: every entry counts as seen
    out.first=G.known({welcomed:false,known:[]},ids);
    out.firstNew=G.unseen(news,out.first,'2026-07-20T08:00:00Z',has).length;
    // a later opening keeps the known ids and adds nothing on its own
    out.later=G.known({welcomed:true,known:['a','x']},ids);
    // at most five, newest first
    var many=[];for(var i=1;i<=7;i++)many.push({id:'n'+i,added:'2026-07-0'+i,target:'#n'});
    out.five=G.unseen(many,[],'2026-07-20T08:00:00Z',function(){return true;}).map(function(n){return n.id;});
    // the list of other ids is capped at 50
    var lots=[];for(var j=0;j<70;j++)lots.push('old'+j);
    out.capped=G.known({welcomed:true,known:lots.concat(['a'])},ids).length;
    out.stored=JSON.parse(G.serialize({welcomed:true,step:0,seen:'1.29.0',known:['a','b']}));
  `);
  assertEquals(text(out.update), '["c"]');
  assertEquals(text(out.first), '["c","b","a","old","gone"]');
  assertEquals(out.firstNew, 0);
  assertEquals(text(out.later), '["x","a"]');
  assertEquals(text(out.five), '["n7","n6","n5","n4","n3"]');
  assertEquals(out.capped, 51);
  // the stored state holds the seen ids and nothing of the portfolio
  assertEquals(text(out.stored), '{"v":1,"welcomed":true,"step":0,"seen":"1.29.0","known":["a","b"]}');
});

Deno.test("GuideTest.testStepsWithoutTheirElementAreLeftOut", () => {
  const out = script(`
    var steps=[{target:'#a'},{target:'[data-guide="gold"]'},{target:'#c'}];
    out.kept=G.usable(steps,function(t){return t!=='[data-guide="gold"]';}).map(function(s){return s.target;});
  `);
  assertEquals(text(out.kept), '["#a","#c"]');
});

Deno.test("GuideTest.testPopoverStaysInsideTheWindow", () => {
  const out = script(`
    var w={width:375,height:700},p={width:351,height:200};
    out.below=G.place({left:40,top:100,bottom:140},p,w,12);
    out.above=G.place({left:300,top:600,bottom:650},p,w,12);
    out.tall=G.place({left:0,top:-200,bottom:900},p,w,12);
  `);
  assertEquals(text(out.below), '{"left":12,"top":152}');
  assertEquals(text(out.above), '{"left":12,"top":388}');
  assertEquals(text(out.tall), '{"left":12,"top":488}');
});

// The helpers of the guide at the edges that the Java tests do not reach (the Java code has the same branches).
Deno.test("GuideTest.testHelpersAtTheirEdges", () => {
  let thrown: unknown = null;
  try {
    Guide.concept("no-such-concept");
  } catch (e) {
    thrown = e;
  }
  assert(thrown instanceof Error && thrown.message === "No such concept: no-such-concept");
  assertEquals(Guide.afterHeading("<p>no heading</p>", "<b>note</b>"), "<p>no heading</p>");
  assertEquals(Guide.afterHeading("<h2>A</h2><p>x</p>", "<i>n</i>"), "<h2>A</h2><i>n</i><p>x</p>");
  assertEquals(Guide.join(["a"]), "a");
  assertEquals(Guide.join(["a", "b"]), "a and b");
  assertEquals(Guide.join(["a", "b", "c"]), "a, b and c");
  const row = (contributions: { direct: boolean; label: string }[]) => ({
    kind: "COMPANY",
    label: "Synthetic Co",
    shareText: "5.0%",
    contributions,
  });
  // a company without a contribution names no source
  assertEquals(Guide.exposureExample({ rows: [row([])] } as never), null);
  // at most three distinct sources are named
  const text = Guide.exposureExample({
    rows: [row([
      { direct: true, label: "x" },
      { direct: false, label: "Fund A" },
      { direct: false, label: "Fund A" },
      { direct: false, label: "Fund B" },
      { direct: false, label: "Fund C" },
    ])],
  } as never)!;
  assert(text.includes("Fund A") && text.includes("Fund B") && !text.includes("Fund C"), text);
  assertEquals(Guide.exposureExample({ rows: [] } as never), null);
});
