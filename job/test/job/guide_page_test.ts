// Port of GuidePageTest: the guide of the page (change add-page-guide), on a whole run with invented data and a benchmark.
import { assert, assertEquals } from "@std/assert";
import { join } from "node:path";
import { classic } from "../../src/page/page_writer.ts";
import { FakePpServer } from "../support/fake_pp_server.ts";
import { lensRun } from "../support/run_support.ts";
import { TempFolder } from "../support/temp_folder.ts";
import * as Performance from "../support/synthetic_performance.ts";
import { ALL_WORLD_ETF, SyntheticProviders } from "../support/synthetic_providers.ts";

const TOKEN = "synthetic-pp-token";
const BENCHMARK = ALL_WORLD_ETF;

async function page(temp: TempFolder): Promise<string> {
  await using pp = new FakePpServer(TOKEN).serveStandard();
  Performance.serve(pp, 6);
  const env = {
    LENS_PP_URL: pp.baseUrl(),
    LENS_PP_TOKEN: TOKEN,
    LENS_EULERPOOL_API_KEY: "synthetic-provider-key",
    LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED: "true",
    LENS_CACHE_DIR: join(temp.root, "cache"),
    LENS_OUTPUT_DIR: join(temp.root, "out"),
    LENS_BENCHMARK: BENCHMARK,
  };
  await lensRun(
    env,
    temp.root,
    Performance.withBenchmark(new SyntheticProviders().get, BENCHMARK),
    "2026-07-20T08:00:00Z",
  );
  return Deno.readTextFileSync(classic(join(temp.root, "out")));
}

const count = (text: string, part: string): number => text.split(part).length - 1;

function lensData(page: string): string {
  const start = page.indexOf(">", page.lastIndexOf('<script type="application/json" id="lens-data"')) + 1;
  return page.substring(start, page.indexOf("</script>", start));
}

Deno.test("GuidePageTest.testGuideOnTheWholePage", async () => {
  using temp = new TempFolder();
  const html = await page(temp);
  const body = html.substring(0, html.lastIndexOf('<script type="application/json" id="lens-data"'));

  // the Guide button is in the top bar and needs the script
  const topbar = body.substring(body.indexOf('<header class="topbar">'), body.indexOf("</header>"));
  assert(topbar.includes('<div class="guide needs-js"><button type="button" id="guide-btn"'));
  for (const action of ["tour", "resume", "restart", "concepts", "howto"]) {
    assert(topbar.includes(`data-guide-action="${action}"`), action);
  }

  // the welcome card is hidden until the script shows it, above the lead card of the Overview
  const overview = body.indexOf('<section id="overview"');
  const welcome = body.indexOf('id="guide-welcome"');
  assert(overview < welcome && welcome < body.indexOf('data-guide="lead"'));

  // every tour step has its element on this page
  const guide = JSON.parse(lensData(html)).guide;
  for (const step of guide.steps) {
    const target: string = step.target;
    const markup = target.startsWith("#") ? `id="${target.substring(1)}"` : target.replace("[", "").replace("]", "");
    assert(body.includes(markup), target);
  }

  // every what's new entry has its element on this page (change add-whats-new)
  const news = guide.news;
  assert(news.length > 0);
  for (const entry of news) {
    const target: string = entry.target;
    const markup = target.startsWith("#") ? `id="${target.substring(1)}"` : target.replace("[", "").replace("]", "");
    assert(body.includes(markup), target);
  }
  assert(body.includes('data-guide-action="news" hidden>'));

  // one "How to read" note per view, with the user's numbers where the page has them
  for (const view of ["overview", "performance", "strategy", "review", "exposure", "funds", "quality"]) {
    assertEquals(count(body, `<details class="howto" data-howto="${view}">`), 1, view);
  }
  let exposureNote = body.substring(body.indexOf('data-howto="exposure"'));
  exposureNote = exposureNote.substring(0, exposureNote.indexOf("</details>"));
  assert(
    /On your page: .+ is your largest company with [0-9.,]+% of the look-through\. It comes from .+\./.test(
      exposureNote,
    ),
    exposureNote,
  );
  assert(body.includes("signals fired on this page.") || body.includes("No signal fired on this page."));

  // the concepts follow the views, and marked terms link to them, sort attributes kept
  assert(body.indexOf('<section id="concepts"') > body.indexOf('<section id="quality"'));
  for (
    const concept of [
      "volatility",
      "drawdown",
      "excess-return",
      "look-through",
      "direct-indirect",
      "pp",
      "benchmark",
      "risk-budget",
      "coverage",
      "composition-date",
    ]
  ) {
    assert(body.includes(`data-concept="${concept}"`), concept);
    assert(body.includes(`<div id="concept-${concept}">`), concept);
  }
  assert(/<th class="num pct" title="Volatility" data-sort="\d+" tabindex="0"><a class="term"/.test(body));
  // the periods the script builds later carry the marks too
  const perfData = html.substring(html.indexOf('id="perf-data">'));
  assert(perfData.substring(0, perfData.indexOf("</script>")).includes('data-concept=\\"volatility\\"'));
});
