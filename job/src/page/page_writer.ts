// Port of io.portfoliolens.page.PageWriter: writes the Breakdown as one self-contained page: inline CSS, server-rendered
// SVG, the table, the data status, the result data as embedded JSON and a short inline script for grouping, sorting,
// linked selection and the staleness notice. Nothing is loaded from the network, and without scripts the Company grouping
// is shown in full. This is the classic page (`lens-classic.html`, or `index.html` where the build has no new page).
//
// Port notes. The text is the Java text, byte for byte (test/data/java_page_vectors.json pins the whole page of the
// golden runs). Java's hash maps keyed by row keys are maps keyed by the Java text of the key here; `hash` hashes that
// text, as Java hashes `String.valueOf(list)`. Texts that Java formats (`%.1f`, `%,d`) go through java_format.ts.
import { createHash } from "node:crypto";
import { toPlainString } from "../core/big_scale.ts";
import { DECIMAL64 } from "../core/monthly_returns.ts";
import { join } from "node:path";
import { Dec } from "../core/decimal.ts";
import type { Category } from "../core/look_through_result.ts";
import { riskBudget as riskBudgetOf } from "../core/risk_budget.ts";
import type { Budget } from "../core/risk_budget.ts";
import { signalsOf, signalsOfFund } from "../core/review_signals.ts";
import { kindResult } from "../core/review_signals.ts";
import { asCompositionInstrument } from "../core/held_instrument.ts";
import { Num } from "../provider/provider_json.ts";
import { compact, doubleText } from "../data/page_data_writer.ts";
import { exhausted } from "../core/composition_request_budget.ts";
import * as AtomicFiles from "../job/atomic_files.ts";
import type { Out } from "../job/gson.ts";
import { type DataQuality, dataQualityOf } from "./data_quality.ts";
import { funds as fundRowsOf, unclassified } from "./fund_rows.ts";
import * as Guide from "./guide.ts";
import * as GuideTexts from "./guide_texts.ts";
import { JS as GUIDE_JS } from "./guide_script.ts";
import { escape as e, hint, scriptJson } from "./html.ts";
import { formatFixed } from "./java_format.ts";
import { localDateTimeOf } from "./local_time.ts";
import { companyText, type FundStatus, listed, summaryLine, summaryRow } from "./look_through_data_status.ts";
import { type Grouping, groupingLabel, GROUPINGS } from "./look_through_grouping.ts";
import { LookThroughOverlapModel } from "./look_through_overlap_model.ts";
import {
  type CategoryRow,
  chart as chartOf,
  type ChartCompany,
  type ChartModel,
  type CompanyRow,
  type ContributionRow,
  directFraction,
  formatAmount,
  type GroupRow,
  isChartEmpty,
  isGrouped,
  legend,
  LookThroughViewPresenter,
  type Model,
  type RowKey,
  type Segment,
  type SegmentKind,
  top,
  TOP_COMPANIES,
  widths,
} from "./look_through_view_presenter.ts";
import { format } from "./message_format.ts";
import { OverviewSection } from "./overview_section.ts";
import type { PageInput } from "./page_input.ts";
import { PerformanceSection } from "./performance_section.ts";
import { ReviewSection } from "./review_section.ts";
import * as ReviewModule from "./review_section.ts";
import { JS_WITHOUT_GUIDE } from "./script.ts";
import { StrategySection } from "./strategy_section.ts";
import { CSS } from "./style.ts";
import * as Texts from "./texts.ts";
import { Values } from "./values.ts";
import { grouped, type Rect, squarify } from "./treemap_layout.ts";
import * as ChartColors from "./chart_colors.ts";
import * as Views from "./views.ts";

export const PAGE = "index.html";

/** Today's page beside the new page (change switch-to-new-page, D1). */
export const CLASSIC = "lens-classic.html";

export const TITLE = "Portfolio Lens";

/** Settings named on the page; their values never appear. */
const KEY_SETTING = "LENS_EULERPOOL_API_KEY";
const CONFIRMATION = "LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true";

const CHART_WIDTH = 640;
/** Shade of an overlap cell above which its text takes the contrast colour. */
const DARK_CELL = 0.6;
const TREEMAP_HEIGHT = 380;

/** Company rows rendered into the page; the rest is built from the embedded data on demand. */
export const TOP_ROWS = 200;
/**
 * Treemap tiles smaller than this area (in chart units, the chart is 640 x 380) are merged into one "Other" tile per
 * group, so the page stays small for thousands of companies.
 */
export const MIN_TILE_AREA = 140;

const presenter = new LookThroughViewPresenter();

/** The whole script of the page, as Java's `Script.JS`. */
const SCRIPT = JS_WITHOUT_GUIDE + GUIDE_JS;

/** `Character.isWhitespace`: the white space of the JDK (not the no-break spaces). */
function isWhitespace(c: number): boolean {
  return (c >= 9 && c <= 13) || (c >= 0x1c && c <= 0x20) || c === 0x1680 || (c >= 0x2000 && c <= 0x2006) ||
    (c >= 0x2008 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x205f || c === 0x3000;
}

/** `String.isBlank`: no character but white space. */
const isBlank = (text: string): boolean => [...text].every((c) => isWhitespace(c.codePointAt(0)!));

/** `String.trim`: strips every character up to U+0020 (not other white space such as U+00A0). */
function javaTrim(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && text.charCodeAt(start) <= 0x20) start++;
  while (end > start && text.charCodeAt(end - 1) <= 0x20) end--;
  return text.substring(start, end);
}

/** The Java `toString` of a part of a row key (a list, a record, a map or a text). */
function javaText(part: unknown): string {
  if (typeof part === "string" || typeof part === "number") return String(part);
  if (Array.isArray(part)) return `[${part.map(javaText).join(", ")}]`;
  const record = part as { readonly [name: string]: string };
  const names = Object.keys(record);
  if (names.length === 2 && names[0] === "namespace" && names[1] === "value") {
    return `Identifier[namespace=${record["namespace"]}, value=${record["value"]}]`;
  }
  // parity: the Java map of identifiers lists its entries in an order that changes with the JVM; here in the order of the object
  return `{${names.map((name) => `${name}=${record[name]}`).join(", ")}}`;
}

/** The company identity part of a row key: the kind and the identity, without suffixes. */
const identity = (key: RowKey): string => javaText(key.parts.slice(0, Math.min(2, key.parts.length)));

function hash(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex").substring(0, 10);
}

/** Row id of a company in the Company table; members of a grouping prefix it with the grouping. */
const companyId = (key: RowKey): string => "c" + hash(identity(key));

function rowId(grouping: Grouping, key: RowKey): string {
  if (key.parts.length > 0 && key.parts[0] === "COMPANY") {
    return grouping === "COMPANY" ? companyId(key) : grouping.toLowerCase() + "-" + companyId(key);
  }
  return grouping.toLowerCase() + "-g" + hash(javaText(key.parts));
}

const fraction = (value: number): string => formatFixed(value, 3);
const num = (value: number): string => formatFixed(value, 1);

/** An amount of a table cell: the currency stands in the column head, not in every cell. */
const plain = (value: Dec, currency: string): string =>
  javaTrim(formatAmount(value, currency).replaceAll(currency, ""));

/** The heading of a grouping, for example "Breakdown by Sector". */
export const heading = (grouping: Grouping): string => "Breakdown by " + groupingLabel(grouping);

/** The net cash of funds row of the table, when the result has net cash. */
export function netCash(model: Model): CategoryRow | null {
  return model.rows.find((row): row is CategoryRow =>
    row.kind === "CATEGORY" && row.category === ("NET_CASH" as Category)
  ) ??
    null;
}

const amountAndShare = (model: Model, row: CategoryRow): string =>
  formatAmount(row.value, model.currencyCode) + (row.shareText == null ? "" : ` (${row.shareText})`);

function noticeLines(model: Model): string[] {
  return model.summary.indicatorText.split("\n\n").filter((line) => !isBlank(line));
}

function segmentClass(kind: SegmentKind): string {
  return kind.toLowerCase().replaceAll("_", "-");
}

const segmentTitle = (segment: Segment): string => `${segment.label}: ${segment.valueText}, ${segment.shareText}`;

/**
 * The coverage bar of the Data quality view in small, as layered backgrounds of one element (spec "Overview charts"); the
 * legend of the Data quality view names its parts, and the line next to it states the share.
 */
function coverageBar(model: Model): string {
  if (model.coverage == null) return "";
  const coverage = model.coverage;
  const sizes = widths(coverage, 1000, 0);
  const stops: string[] = [];
  const parts: string[] = [];
  let x = 0;
  for (let i = 0; i < sizes.length; i++) {
    if (sizes[i] <= 0) continue;
    const segment = coverage.segments[i];
    parts.push(`${segment.label} ${segment.shareText}`);
    const name = {
      COMPANIES: "companies",
      UNGROUPED_EQUITY: "ungrouped",
      CASH_OR_OTHER: "cash",
      UNVERIFIED: "unverified",
      UNRESOLVED: "unresolved",
    }[segment.kind];
    stops.push(`var(--cov-${name}) ${doubleText(x / 10)}% ${doubleText((x + sizes[i]) / 10)}%`);
    x += sizes[i];
  }
  if (stops.length === 0) return "";
  return `<span class="cov" role="img" aria-label="${
    e(Texts.LookThroughCoverageCaption.replace(":", "") + " " + parts.join(", "))
  }" style="background:linear-gradient(to right,${stops.join(",")})"></span>`;
}

/** One line on the data quality that leads to its view. */
export function qualityLine(model: Model, quality: DataQuality): string {
  const s = model.summary;
  const line = Texts.LookThroughSummaryResolved + " " + (s.resolvedText ?? "–") +
    (s.fundsText == null ? "" : ` · ${s.fundsText} funds`);
  return `<a class="chip quality-line${quality.attention ? " attention" : ""}" href="#quality" data-view="quality">${
    quality.attention ? "<span>&#9888;</span>" : ""
  }${coverageBar(model)}<span>${e(line)}</span>${
    quality.problemText == null ? "" : `<span>· ${e(quality.problemText)}</span>`
  }</a>`;
}

/**
 * The account cash as a share of cash and the valued securities at the valuation date (change benchmark-best-practice,
 * D8); null in another currency or without a value.
 */
export function cashShare(input: PageInput): Dec | null {
  const cash = input.accountCash;
  if (cash.currencyCode !== input.performance.reportingCurrency) return null;
  const amount = new Dec(cash.amount);
  const total = amount.plus(input.result.total());
  return amount.gt(0) && total.gt(0) ? new Dec(new DECIMAL64(amount).div(total)) : null;
}

/** The company model of a result is merged tile by tile: the shown tiles and the small ones merged into one entry. */
interface Merged {
  readonly shown: readonly ChartCompany[];
  readonly others: readonly ChartCompany[];
  readonly otherCount: number;
  readonly otherWeight: number;
  readonly otherDirect: number;
  readonly threshold: number;
}

/**
 * The text of a merged tile: count, total share and the size limit of its companies, for example "3,882 companies, 33.1%,
 * each below 0.05%". All values are in hundredths of the reporting currency; without a denominator only the count is
 * given. The page script builds the same text for zoomed levels (see `Script.LAYOUT`).
 */
export function mergedLabel(count: number, weight: number, threshold: number, denominator: number | null): string {
  const companies = count.toLocaleString("en-US") + (count === 1 ? " company" : " companies");
  if (denominator == null || denominator <= 0) return companies;
  const share = weight / denominator * 100;
  return `${companies}, ${formatFixed(share, 1)}%, each below ${upperPercent(threshold / denominator * 100)}%`;
}

/** A percentage rounded up to two significant digits, so "below" stays true. */
export function upperPercent(percent: number): string {
  if (!(percent > 0)) return "0";
  const exponent = Math.floor(Math.log10(percent));
  const step = Math.pow(10, exponent - 1);
  const up = Math.ceil(percent / step - 1e-9) * step;
  const decimals = Math.max(0, 1 - exponent);
  const text = formatFixed(up, decimals);
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

export function merge(members: readonly ChartCompany[], scale: number): Merged {
  const shown: ChartCompany[] = [];
  const others: ChartCompany[] = [];
  let count = 0;
  let weight = 0;
  let direct = 0;
  for (const member of members) {
    const value = member.total.toNumber();
    if (value * scale >= MIN_TILE_AREA) shown.push(member);
    else if (value > 0) {
      others.push(member);
      count++;
      weight += value;
      direct += value * directFraction(member);
    }
  }
  return {
    shown,
    others,
    otherCount: count,
    otherWeight: weight,
    otherDirect: direct,
    threshold: scale > 0 ? MIN_TILE_AREA / scale : 0,
  };
}

/** A tile of the treemap: a company, or the merged small companies of an area. */
interface TileItem {
  readonly company: ChartCompany | null;
  readonly merged: Merged | null;
  readonly zoom: string;
  readonly weight: number;
  readonly directFraction: number;
}

/** Amounts of the embedded data in hundredths, as the calculation keeps them. */
const amountOf = (value: Dec): bigint => BigInt(value.toDecimalPlaces(0, Dec.ROUND_HALF_UP).toFixed());

const object = (members: readonly (readonly [string, Out])[]): Map<string, Out> => new Map(members);

/** A Java double as the text that Gson writes. */
const double = (value: number): Num => new Num(doubleText(value));

class PageWriterImpl {
  readonly #input: PageInput;
  readonly #besideNewPage: boolean;
  readonly #out: string[] = [];
  /** Company rows of the Company grouping by the identity part of their key. */
  readonly #companyIndex = new Map<string, number>();
  readonly #companies: CompanyRow[] = [];
  /** Strings of the embedded data, stored once and referenced by index. */
  readonly #stringIndex = new Map<string, number>();
  /** Merged members per grouping and group (-1 for the company view), for the page script. */
  readonly #mergedMembers = new Map<string, Map<string, number[]>>();
  /** Group index in the table and the embedded data, by group row key. */
  readonly #groupIndex = new Map<string, number>();

  constructor(input: PageInput, besideNewPage = false) {
    this.#input = input;
    this.#besideNewPage = besideNewPage;
  }

  #add(...parts: string[]): void {
    for (const part of parts) this.#out.push(part);
  }

  #time(instant: string): string {
    return Values.DateTime.format(localDateTimeOf(instant, this.#input.zone));
  }

  #string(text: string): number {
    let index = this.#stringIndex.get(text);
    if (index === undefined) {
      index = this.#stringIndex.size;
      this.#stringIndex.set(text, index);
    }
    return index;
  }

  page(): string {
    const input = this.#input;
    const models = new Map<Grouping, Model>();
    for (const grouping of GROUPINGS) models.set(grouping, presenter.present(input.result, grouping, input.attributes));
    const company = models.get("COMPANY")!;
    for (const row of company.rows) {
      if (row.kind === "COMPANY") {
        const id = identity(row.key);
        if (!this.#companyIndex.has(id)) this.#companyIndex.set(id, this.#companies.length);
        this.#companies.push(row);
      }
    }

    this.#add(
      '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n',
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n',
      '<meta name="generator" content="Portfolio Lens ',
      e(input.version),
      '">\n',
      // set before the first paint, so styles that need the script apply at once
      "<title>",
      TITLE,
      "</title>\n<script>document.documentElement.className='js'</script>\n<style>",
      CSS,
      "</style>\n</head>\n<body>\n",
    );
    const unconfirmed = input.provider === "UNCONFIRMED";
    const statusRows = listed(input.dataStatus, company.directlyClassified);
    // statuses of an unconfirmed provider are not used, so they raise no warning
    const quality = dataQualityOf(unconfirmed ? [] : statusRows, company);
    this.#header(company);
    this.#banner();
    const performance = new PerformanceSection(input.performance, input.signals, cashShare(input));
    const overview = new OverviewSection(
      performance,
      input.signals,
      company,
      this.#companies,
      qualityLine(company, quality),
    );
    // the guide (change add-page-guide): the welcome card above the Overview, a "How to read" note in every view
    this.#add(Guide.afterHeading(
      overview.html(),
      Guide.welcome() + Guide.howTo(Views.OVERVIEW_ID, GuideTexts.HowToOverview, null),
    ));
    this.#add(Guide.afterHeading(
      performance.html(),
      Guide.howTo(Views.PERFORMANCE_ID, GuideTexts.HowToPerformance, null),
    ));
    this.#add(Guide.afterHeading(
      new StrategySection(
        input.strategy,
        input.performance.reportingCurrency,
        overview.sinceFirstTradeLead(),
        input.performance.comparisonStart,
        this.#riskBudget(),
      ).html(),
      Guide.howTo(Views.STRATEGY_ID, GuideTexts.HowToStrategy, null),
    ));
    const signalCount = signalsOf(input.signals).length;
    this.#add(Guide.afterHeading(
      new ReviewSection(
        input.signals,
        input.performance.reportingCurrency,
        input.performance.benchmarkState,
        performance.soldDates(),
      ).html(),
      Guide.howTo(
        Views.REVIEW_ID,
        GuideTexts.HowToReview,
        signalCount === 0 ? GuideTexts.HowToReviewNone : format(GuideTexts.HowToReviewCount, signalCount),
      ),
    ));
    this.#add(
      '<section id="',
      Views.EXPOSURE,
      '" class="page-section"><h2>',
      Views.heading(Views.EXPOSURE),
      "</h2>\n",
      Guide.howTo(Views.EXPOSURE, GuideTexts.HowToExposure, Guide.exposureExample(company)),
    );
    this.#exposureToolbar();
    this.#summary(company, quality);
    const companyNotices = noticeLines(company);
    for (const model of models.values()) {
      let gi = 0;
      for (const row of model.rows) if (row.kind === "GROUP") this.#groupIndex.set(javaText(row.key.parts), gi++);
    }
    this.#add('<main class="panes">\n<div class="chart-pane" data-tab="treemap" data-guide="charts">');
    this.#tabs();
    for (const [grouping, model] of models) this.#charts(grouping, model);
    this.#add('</div>\n<div class="table-pane" data-guide="table">');
    for (const [grouping, model] of models) this.#view(grouping, model, companyNotices);
    this.#add("</div>\n</main>\n</section>\n");
    this.#funds(company, statusRows, unconfirmed);
    this.#add(
      '<section id="',
      Views.QUALITY,
      '" class="page-section"><h2>',
      Views.heading(Views.QUALITY),
      "</h2>\n",
      Guide.howTo(
        Views.QUALITY,
        GuideTexts.HowToQuality,
        company.summary.resolvedText == null
          ? null
          : format(GuideTexts.HowToQualityExample, company.summary.resolvedText),
      ),
    );
    this.#qualityTiles(company, quality);
    this.#coverage(company);
    this.#notices(company);
    this.#dataStatus(company, statusRows, unconfirmed);
    this.#add("</section>\n");
    this.#add(Guide.concepts());
    // marked terms link to their concept; the embedded data below stays as it is
    const body = Guide.markTerms(this.#out.join(""));
    this.#out.length = 0;
    this.#out.push(body);
    this.#add(
      "<footer><p>Portfolio Lens is an independent project. It is not part of Portfolio Performance and is not",
      " supported by the Portfolio Performance maintainers. It is not affiliated with any data provider.",
      " Provider permissions and data completeness are not verified.</p>",
      "<p>Generated by Portfolio Lens ",
      e(input.version),
      ".</p></footer>\n",
    );
    this.#add(
      '<script type="application/json" id="lens-data">',
      scriptJson(compact(this.#json(models))),
      "</script>\n",
    );
    this.#add("<script>", SCRIPT, "</script>\n</body>\n</html>\n");
    return this.#out.join("");
  }

  /**
   * The bar that stays at the top: the view tabs in its first line; file, valuation date, generation time and the
   * staleness notice in its second. Controls that belong to one view are in that view's toolbar. Both lines have a fixed
   * height, so the notice moves nothing when it appears. The heading is the title of the page; with scripts it follows the
   * grouping and is only read aloud.
   */
  #header(company: Model): void {
    const input = this.#input;
    this.#add(
      '<header class="topbar"><div class="bar-main"><h1 id="heading">',
      e(heading("COMPANY")),
      "</h1>",
      '<nav class="sections" aria-label="',
      Texts.ViewsLabel,
      '">',
    );
    for (const view of Views.ALL) {
      this.#add(`<a href="#${view.id}" data-view="${view.id}">`, e(view.heading));
      // the number of signals as a badge; no badge without signals (change view-tabs, D3)
      const signalCount = signalsOf(input.signals).length;
      if (view.id === ReviewModule.ID && signalCount > 0) {
        this.#add(
          '<span class="count" title="',
          format(Texts.ChipSignals, signalCount),
          '">',
          String(signalCount),
          "</span>",
        );
      }
      this.#add("</a>");
    }
    this.#add("</nav>");
    if (this.#besideNewPage) this.#add('<a id="newpage" class="newpage" href="', PAGE, '">', Texts.NewPage, "</a>");
    this.#add(
      Guide.button(),
      "</div>",
      '<p class="meta"><span id="stale" class="stale" hidden></span>Portfolio Lens &middot; ',
      e(input.fileLabel),
      " &middot; ",
      e(company.summary.asOfText),
      " &middot; Generated ",
      '<time id="generated" datetime="',
      input.generatedAt,
      '">',
      e(this.#time(input.generatedAt)),
      "</time></p></header>\n",
    );
  }

  /** The toolbar of the Breakdown view (id `exposure`): "Group by" and the company search. They need the script. */
  #exposureToolbar(): void {
    this.#add(
      '<div class="toolbar needs-js"><label for="grouping">',
      e(Texts.LookThroughBreakdownBy),
      '</label> <select id="grouping" disabled>',
    );
    for (const grouping of GROUPINGS) {
      this.#add(`<option value="${grouping}">`, e(groupingLabel(grouping)), "</option>");
    }
    this.#add(
      '</select><input type="search" id="search" placeholder="Find company"',
      ' aria-label="Find company" autocomplete="off" spellcheck="false"></div>\n',
    );
  }

  #banner(): void {
    const kind = this.#input.banner;
    if (kind == null) return;
    const text = {
      UNCONFIRMED: "The Eulerpool API key has no effect: provider data is requested and used only after" +
        " you confirm that your Eulerpool plan allows storing its data locally. Add the setting " + CONFIRMATION + ".",
      NO_KEY: Texts.LookThroughBannerNoKey + " Set " + KEY_SETTING + " or " + KEY_SETTING + "_FILE.",
      SUSPENDED: Texts.LookThroughBannerSuspended + " Change " + KEY_SETTING + " to a valid key; the next run retries.",
      EMPTY: Texts.LookThroughLabelEmptyPortfolio,
    }[kind];
    const cls = kind === "EMPTY" ? "banner info" : "banner warning";
    this.#add(`<div class="${cls}" role="alert" id="banner" data-kind="${kind}">`, "<p>", e(text), "</p>");
    if (kind === "UNCONFIRMED") this.#add("<p><code>", CONFIRMATION, "</code></p>");
    this.#add("</div>\n");
  }

  /** Figures about the portfolio, and one line on the data quality that leads to its section. */
  #summary(model: Model, quality: DataQuality): void {
    const s = model.summary;
    this.#add('<div class="summary"><dl>');
    this.#item(Texts.LookThroughSummaryValue, s.valueText, null, "", false);
    const cash = netCash(model);
    if (cash != null) {
      this.#item(
        Texts.LookThroughCategoryNetCash,
        amountAndShare(model, cash),
        Texts.LookThroughNetCashTooltip,
        "",
        false,
      );
    }
    this.#item(Texts.LookThroughSummaryTopTen, s.topTenText ?? "–", null, "", false);
    if (s.largest != null) {
      const largest = s.largest;
      this.#item(
        Texts.LookThroughSummaryLargest,
        largest.shareText,
        Texts.LookThroughSummaryLargestTooltip +
          (s.largestDominant
            ? "\n" + format(Texts.LookThroughNoticeConcentration, largest.name, largest.shareText)
            : ""),
        largest.name,
        s.largestDominant,
      );
    }
    if (s.effective != null) {
      const effective = s.effective;
      this.#item(
        Texts.LookThroughSummaryConcentration,
        effective.text,
        effective.tooltip,
        format(Texts.LookThroughSummaryConcentrationBasis, effective.companies),
        false,
      );
    }
    this.#add("</dl>");
    this.#add(qualityLine(model, quality), "</div>\n");
  }

  /**
   * The risk budget since the first trade, only with benchmark prices (change risk-budget): the growth points of that
   * period, the risk comparison of the Strategy view, the largest company of the look-through and the benchmark's
   * largest constituent.
   */
  #riskBudget(): Budget | null {
    const performance = this.#input.performance;
    if (performance.benchmarks.length === 0) return null;
    const growth = performance.growth.find((g) => g.kind === "SINCE_FIRST_TRADE")?.points ?? [];
    const risk = this.#input.strategy?.evidence.risk ?? null;
    const largest = this.#companies.find((c) => c.total.gt(0) && c.share != null);
    return riskBudgetOf(
      growth,
      risk,
      largest == null ? null : { name: largest.label, share: largest.share! },
      this.#input.benchmarkLeader,
      this.#input.limits,
    );
  }

  /** The notes on the calculation, as one list in the Data quality section. */
  #notices(model: Model): void {
    const input = this.#input;
    this.#add('<ul class="notices">');
    for (const line of noticeLines(model)) this.#add("<li>", e(line), "</li>");
    if (input.accountCash.amount !== 0) {
      this.#add(
        "<li>",
        e(
          "Account cash not included: " +
            formatAmount(new Dec(input.accountCash.amount), input.accountCash.currencyCode),
        ),
        "</li>",
      );
    }
    if (input.unsupportedHoldingTypes.length > 0) {
      this.#add(
        "<li>",
        e(
          input.unsupportedHoldingTypes.length + " holding(s) of a type Lens does not know were not" +
            " analysed: " + [...new Set(input.unsupportedHoldingTypes)].join(", "),
        ),
        "</li>",
      );
    }
    this.#add(
      "<li>",
      e("Current valuations are combined with the composition dates shown in the fund table."),
      "</li></ul>\n",
    );
  }

  /** The note under a chart that does not draw the net cash of funds. */
  #netCashNote(model: Model): void {
    const row = netCash(model);
    if (row == null) return;
    this.#add(
      '<p class="chart-note">',
      e(format(Texts.LookThroughNetCashNotShown, formatAmount(row.value, model.currencyCode), row.shareText ?? "–")),
      "</p>",
    );
  }

  /** A summary figure; the note is a second, smaller line, the mark flags a figure that needs attention. */
  #item(label: string, value: string, tooltip: string | null, note: string, marked: boolean): void {
    this.#add(
      "<div><dt>",
      e(label),
      "</dt><dd>",
      marked ? '<span class="card-mark">&#9888;</span>' : "",
      "<span",
      tooltip == null ? "" : ` title="${e(tooltip)}"`,
      ">",
      e(value),
      "</span>",
      tooltip == null ? "" : hint(tooltip),
      note === "" ? "" : "<small>" + e(note) + "</small>",
      "</dd></div>",
    );
  }

  #coverage(model: Model): void {
    this.#add('<section class="coverage"><h3>', e(Texts.LookThroughCoverageCaption.replace(":", "")), "</h3>");
    if (model.coverage == null) {
      this.#add(
        "<p>",
        e(model.empty ? Texts.LookThroughLabelEmptyPortfolio : Texts.LookThroughCoverageUnavailable),
        "</p></section>\n",
      );
      return;
    }
    const coverage = model.coverage;
    const width = 1000;
    const sizes = widths(coverage, width, 4);
    this.#add(
      '<svg class="bar" viewBox="0 0 ',
      String(width),
      ' 24" preserveAspectRatio="none" role="img"',
      ' aria-label="',
      e(Texts.LookThroughCoverageCaption),
      '">',
    );
    let x = 0;
    for (let i = 0; i < sizes.length; i++) {
      if (sizes[i] <= 0) continue;
      const segment = coverage.segments[i];
      this.#add(
        '<rect class="cov-',
        segmentClass(segment.kind),
        '" x="',
        String(x),
        '" y="0" width="',
        String(sizes[i]),
        '" height="24"><title>',
        e(segmentTitle(segment)),
        "</title></rect>",
      );
      x += sizes[i];
    }
    this.#add('</svg><ul class="legend">');
    for (const segment of legend(coverage)) {
      this.#add(
        '<li title="',
        e(segmentTitle(segment)),
        '"><span class="swatch cov-',
        segmentClass(segment.kind),
        '"></span>',
        e(segment.label),
        " ",
        e(segment.shareText),
        ' <span class="legend-amount">',
        e(segment.valueText),
        "</span></li>",
      );
    }
    this.#add("</ul>");
    this.#netCashNote(model);
    this.#add("</section>\n");
  }

  /** The chart kinds of the chart pane; the script turns the buttons into tabs. */
  #tabs(): void {
    this.#add('<div class="tabs needs-js" role="tablist" aria-label="Chart">');
    const kinds = ["treemap", "bars"];
    const labels = [Texts.LookThroughChartTreemap, Texts.LookThroughChartTopCompanies];
    for (let i = 0; i < kinds.length; i++) {
      this.#add(
        '<button type="button" role="tab" id="tab-',
        kinds[i],
        '" data-chart="',
        kinds[i],
        '" aria-selected="',
        i === 0 ? "true" : "false",
        '" tabindex="',
        i === 0 ? "0" : "-1",
        '">',
        e(labels[i]),
        "</button>",
      );
    }
    this.#add("</div>");
  }

  /**
   * The treemap and the bar chart of a grouping. Every figure has the same parts of the same height: a line above the
   * chart, the chart in a 640 x 380 box, a legend line and, when the result has net cash, a note line. The pane therefore
   * keeps its height on every tab.
   */
  #charts(grouping: Grouping, model: Model): void {
    const chart = chartOf(model);
    const note = netCash(model) != null;
    const hiddenUnlessCompany = grouping === "COMPANY" ? "" : " hidden";
    this.#add(
      `<figure class="chart" data-chart="treemap" data-grouping="${grouping}"`,
      hiddenUnlessCompany,
      '><div class="chart-head overview"><button type="button"',
      ' class="back needs-js" hidden>&#8249; Back</button><nav class="crumbs"',
      ' aria-label="Treemap level"></nav><span class="chart-caption">',
      e(Texts.LookThroughChartTreemap),
      '</span></div><div class="chart-box">',
    );
    if (isChartEmpty(chart)) this.#add('<p class="empty">', e(Texts.LookThroughChartEmpty), "</p>");
    else this.#treemap(grouping, chart);
    // the tile color encodes the direct part on a continuous green-to-blue scale
    this.#add(
      '</div><p class="chart-legend"><span class="legend-caption">',
      e(Texts.LookThroughChartTileColor),
      "</span> ",
      e(Texts.LookThroughChartHeldDirectly),
      ' <span class="gradient"></span> ',
      e(Texts.LookThroughChartThroughFunds),
      "</p>",
    );
    this.#netCashNote(model);
    this.#add("</figure>");
    this.#add(
      `<figure class="chart" data-chart="bars" data-grouping="${grouping}"`,
      hiddenUnlessCompany,
      '><div class="chart-head"><span class="chart-caption">',
      e(Texts.LookThroughChartTopCompanies),
      '</span></div><div class="chart-box">',
    );
    if (isChartEmpty(chart)) this.#add('<p class="empty">', e(Texts.LookThroughChartEmpty), "</p>");
    else this.#bars(grouping, chart, model.currencyCode);
    this.#add(
      '</div><p class="chart-legend"><span class="legend-caption">',
      e(Texts.LookThroughChartBarColor),
      '</span> <span class="swatch direct"></span>',
      e(Texts.LookThroughChartHeldDirectly),
      ' <span class="swatch indirect"></span>',
      e(Texts.LookThroughChartThroughFunds),
      "</p>",
      note ? '<p class="chart-note">&nbsp;</p>' : "",
      "</figure>\n",
    );
  }

  /** The notices and the table of a grouping. */
  #view(grouping: Grouping, model: Model, companyNotices: readonly string[]): void {
    this.#add(
      `<section class="view" id="view-${grouping}" data-grouping="${grouping}" data-title="`,
      e(heading(grouping)),
      '"',
      grouping === "COMPANY" ? "" : " hidden",
      ">",
    );
    for (const line of noticeLines(model)) {
      if (!companyNotices.includes(line)) this.#add('<p class="view-notice">', e(line), "</p>");
    }
    this.#add('<p class="table-unit">Amounts in ', e(model.currencyCode), "</p>");
    this.#table(grouping, model);
    this.#add("</section>\n");
  }

  #tileTitle(company: ChartCompany, currency: string): string {
    const lines: string[] = [];
    lines.push(company.label);
    lines.push(formatAmount(company.total, currency) + (company.shareText == null ? "" : ", " + company.shareText));
    lines.push(Texts.LookThroughColumnDirect + ": " + formatAmount(company.direct, currency));
    lines.push(Texts.LookThroughColumnIndirect + ": " + formatAmount(company.indirect, currency));
    if (company.detail != null) lines.push(company.detail);
    return lines.join("\n");
  }

  /** `zoom` names the merged tile for the page script: the group index, or "all". */
  #items(grouping: Grouping, zoom: string, merged: Merged): TileItem[] {
    const items: TileItem[] = [];
    for (const c of merged.shown) {
      items.push({ company: c, merged: null, zoom, weight: c.total.toNumber(), directFraction: directFraction(c) });
    }
    if (merged.otherCount > 0) {
      items.push({
        company: null,
        merged,
        zoom,
        weight: merged.otherWeight,
        directFraction: merged.otherWeight > 0 ? merged.otherDirect / merged.otherWeight : 0,
      });
      const indexes: number[] = [];
      for (const other of merged.others) {
        const index = this.#companyIndex.get(identity(other.key));
        if (index !== undefined) indexes.push(index);
      }
      let byZoom = this.#mergedMembers.get(grouping);
      if (byZoom === undefined) {
        byZoom = new Map();
        this.#mergedMembers.set(grouping, byZoom);
      }
      byZoom.set(zoom, indexes);
    }
    return items;
  }

  #treemap(grouping: Grouping, chart: ChartModel): void {
    const currency = this.#input.result.valuation.valuedSubset.currencyCode;
    const area: Rect = { x: 0, y: 0, width: CHART_WIDTH, height: TREEMAP_HEIGHT };
    this.#add(
      `<svg class="treemap" data-grouping="${grouping}" viewBox="0 0 `,
      String(CHART_WIDTH),
      " ",
      String(TREEMAP_HEIGHT),
      '" role="group" aria-label="',
      e(Texts.LookThroughChartTreemap),
      '">',
      '<rect class="tm-bg" x="0" y="0" width="',
      String(CHART_WIDTH),
      '" height="',
      String(TREEMAP_HEIGHT),
      '"/>',
    );
    const isOther = (item: TileItem): boolean => item.company == null;
    if (isGrouped(chart)) {
      const total = chart.groups.reduce((sum, g) => sum + g.group.total.toNumber(), 0);
      const scale = total > 0 ? area.width * area.height / total : 0;
      const layout = grouped(
        chart.groups,
        (g) => g.group.total.toNumber(),
        (g) =>
          this.#items(
            grouping,
            String(this.#groupIndex.get(javaText(g.group.key.parts)) ?? -1),
            merge(g.companies, scale),
          ),
        (item) => item.weight,
        area,
        isOther,
      );
      for (const group of layout) {
        const r = group.rect;
        const key = group.group.group.key;
        const id = rowId(grouping, key);
        const gi = String(this.#groupIndex.get(javaText(key.parts)) ?? -1);
        this.#add(
          '<g><rect class="tm-group" x="',
          num(r.x),
          '" y="',
          num(r.y),
          '" width="',
          num(r.width),
          '" height="',
          num(r.height),
          '"/>',
        );
        if (group.header) {
          this.#label(
            r.x + 3,
            r.y + 12,
            r.width - 6,
            group.group.group.label + (group.group.group.shareText == null ? "" : " " + group.group.group.shareText),
            "tm-group-label",
          );
        }
        this.#add("</g>");
        for (const tile of group.members) this.#tile(grouping, tile.item, tile.rect, currency, false);
        // one area over the whole group takes click and focus: it shows the group's companies
        const title = this.#tileTitle(group.group.group, currency) + "\nClick to show its companies";
        this.#add(
          '<a href="#',
          id,
          '" class="tm-zoom" data-row="',
          id,
          '" data-zoom="',
          gi,
          '" aria-label="',
          e(title.replaceAll("\n", " ")),
          '"><title>',
          e(title),
          '</title><rect class="tm-overlay" x="',
          num(r.x),
          '" y="',
          num(r.y),
          '" width="',
          num(r.width),
          '" height="',
          num(r.height),
          '"/></a>',
        );
      }
    } else {
      const total = chart.companies.reduce((sum, c) => sum + c.total.toNumber(), 0);
      const scale = total > 0 ? area.width * area.height / total : 0;
      for (
        const tile of squarify(
          this.#items(grouping, "all", merge(chart.companies, scale)),
          (item) => item.weight,
          area,
          isOther,
        )
      ) {
        this.#tile(grouping, tile.item, tile.rect, currency, true);
      }
    }
    this.#add("</svg>");
  }

  /** `active`: whether the tile takes click and focus itself; in a grouped overview the area of its group does. */
  #tile(grouping: Grouping, item: TileItem, r: Rect, currency: string, active: boolean): void {
    if (item.company == null) {
      const merged = item.merged!;
      const text = mergedLabel(
        merged.otherCount,
        merged.otherWeight,
        merged.threshold,
        this.#input.result.denominator()?.amount ?? null,
      );
      this.#add(
        '<g class="tm-merged"',
        active ? ' role="button" tabindex="0"' : "",
        ' data-zoom="',
        e(item.zoom),
        '" aria-label="',
        e(text + ". Press Enter to explore."),
        '"><title>',
        e(text + "\nClick to explore"),
        '</title><rect class="tm-tile tm-other" x="',
        num(r.x),
        '" y="',
        num(r.y),
        '" width="',
        num(r.width),
        '" height="',
        num(r.height),
        '"/>',
      );
      if (r.width >= 48 && r.height >= 20) {
        this.#label(r.x + 4, r.y + 14, r.width - 8, text, "tm-label tm-merged-label");
        if (r.height >= 34) {
          this.#label(r.x + 4, r.y + 28, r.width - 8, "Click to explore ›", "tm-share tm-merged-label");
        }
      }
      this.#add("</g>");
      return;
    }
    const company = item.company;
    const id = rowId(grouping, company.key);
    this.#add(
      '<a href="#',
      id,
      '" data-row="',
      id,
      '"',
      active ? "" : ' tabindex="-1"',
      '><rect class="tm-tile" style="',
      ChartColors.tileStyle(item.directFraction),
      '" x="',
      num(r.x),
      '" y="',
      num(r.y),
      '" width="',
      num(r.width),
      '" height="',
      num(r.height),
      '"><title>',
      e(this.#tileTitle(company, currency)),
      "</title></rect>",
    );
    if (r.width >= 48 && r.height >= 30) {
      this.#label(r.x + 4, r.y + 14, r.width - 8, company.label, "tm-label");
      if (company.shareText != null) this.#label(r.x + 4, r.y + 27, r.width - 8, company.shareText, "tm-share");
    }
    this.#add("</a>");
  }

  /** Text cut to the width, estimated at 6.2 units per character of the 11-unit font. */
  #label(x: number, y: number, width: number, text: string, cls: string): void {
    const max = Math.floor(width / 6.2);
    if (max < 2) return;
    const shown = text.length > max ? text.substring(0, Math.max(1, max - 1)) + "…" : text;
    this.#add('<text class="', cls, '" x="', num(x), '" y="', num(y), '">', e(shown), "</text>");
  }

  #bars(grouping: Grouping, chart: ChartModel, currency: string): void {
    const shown = top(chart);
    // 20 rows fill the box of the treemap, so both charts have the same size
    const rowHeight = (TREEMAP_HEIGHT - 4.0) / TOP_COMPANIES;
    const labelWidth = 190;
    const valueTexts = shown.map((c) =>
      formatAmount(c.total, currency) + (c.shareText == null ? "" : "  " + c.shareText)
    );
    // the value axis leaves room for the longest label
    const valueRoom = Math.max(0, ...valueTexts.map((t) => t.length)) * 6.4 + 8;
    const barRoom = Math.max(60, CHART_WIDTH - labelWidth - valueRoom);
    const max = shown.length === 0 ? 1 : Math.max(...shown.map((c) => c.total.toNumber()));
    this.#add(
      '<svg class="bars" viewBox="0 0 ',
      String(CHART_WIDTH),
      " ",
      String(TREEMAP_HEIGHT),
      '" role="img" aria-label="',
      e(Texts.LookThroughChartTopCompanies),
      '">',
    );
    for (let i = 0; i < shown.length; i++) {
      const c = shown[i];
      const id = rowId(grouping, c.key);
      const y = i * rowHeight + 2;
      const total = c.total.toNumber() / max * barRoom;
      const direct = c.total.gt(0) ? total * directFraction(c) : 0;
      this.#add('<a href="#', id, '" data-row="', id, '"><title>', e(this.#tileTitle(c, currency)), "</title>");
      this.#label(0, y + 13, labelWidth - 6, c.label, "bar-label");
      this.#add(
        '<rect class="bar-direct" x="',
        String(labelWidth),
        '" y="',
        num(y + 2),
        '" width="',
        num(direct),
        '" height="14"/>',
        '<rect class="bar-indirect" x="',
        num(labelWidth + direct),
        '" y="',
        num(y + 2),
        '" width="',
        num(Math.max(0, total - direct)),
        '" height="14"/>',
        '<text class="bar-value" x="',
        num(labelWidth + total + 6),
        '" y="',
        num(y + 13),
        '">',
        e(valueTexts[i]),
        "</text></a>",
      );
    }
    this.#add("</svg>");
  }

  /**
   * Every breakdown table has the same head with the same fixed column widths, so the columns keep their place when the
   * grouping changes or rows are added.
   */
  #table(grouping: Grouping, model: Model): void {
    const currency = model.currencyCode;
    const second = grouping === "COMPANY"
      ? Texts.LookThroughColumnCompany
      : format(Texts.LookThroughColumnGrouped, groupingLabel(grouping));
    this.#add(
      `<table class="breakdown" data-grouping="${grouping}"><thead><tr><th class="rank">`,
      e(Texts.LookThroughColumnRank),
      '</th><th class="name" data-sort="label">',
      e(second),
      '</th><th class="num" data-sort="direct">',
      e(Texts.LookThroughColumnDirect),
      '</th><th class="num" data-sort="indirect">',
      e(Texts.LookThroughColumnIndirect),
      '</th><th class="num" data-sort="total">',
      e(Texts.LookThroughColumnTotal),
      '</th><th class="num share" data-sort="total" title="',
      e(Texts.LookThroughColumnShare),
      '">Share</th></tr></thead>',
    );
    let rank = 0;
    let groupIndex = 0;
    let companyCount = 0;
    for (const row of model.rows) {
      if (row.kind === "COMPANY") {
        rank++;
        companyCount++;
        if (rank <= TOP_ROWS) this.#companyBlock(row, rank, currency);
      } else if (row.kind === "GROUP") {
        const ranked = row.groupKind === "REGULAR";
        const id = rowId(grouping, row.key);
        this.#add(
          '<tbody class="block group" data-group="',
          String(groupIndex++),
          '" data-label="',
          e(row.label),
          '" data-direct="',
          toPlainString(row.direct),
          '" data-indirect="',
          toPlainString(row.indirect),
          '" data-total="',
          toPlainString(row.total),
          '"><tr id="',
          id,
          '" class="top"><td class="rank">',
          ranked ? String(++rank) : "",
          '</td><td><button type="button" class="toggle" aria-expanded="false">',
          e(row.label),
          " (",
          String(row.count),
          ")</button></td>",
        );
        this.#amounts(row.direct, row.indirect, row.total, row.shareText, currency);
        this.#add("</tr></tbody>");
      } else if (row.kind === "CATEGORY") {
        // categories that are empty or round to zero in the currency are not shown
        if (row.value.toDecimalPlaces(0, Dec.ROUND_HALF_UP).isZero()) continue;
        this.#add('<tbody class="block category fixed"><tr class="top"><td class="rank"></td><td>');
        if (row.details.length === 0) this.#add(e(row.label));
        else this.#add("<details><summary>", e(row.label), "</summary></details>");
        this.#add(
          '</td><td></td><td></td><td class="num">',
          e(plain(row.value, currency)),
          '</td><td class="num">',
          e(row.shareText ?? ""),
          "</td></tr>",
        );
        if (row.details.length > 0) {
          this.#add('<tr class="detail"><td></td><td colspan="5"><ul class="contrib sums">');
          for (const detail of row.details) {
            this.#sourceLine(
              detail.direct,
              e(detail.label) + " &middot; " + e(detail.sourceText) +
                (isBlank(detail.note) ? "" : " &middot; " + e(detail.note)),
              detail.value,
              detail.shareText,
              currency,
            );
          }
          this.#add("</ul></td></tr>");
        }
        this.#add("</tbody>");
      } else if (row.kind === "EXCLUDED") {
        this.#add(
          '<tbody class="block excluded fixed"><tr class="top"><td class="rank"></td><td colspan="5">',
          e(row.label),
          ' &middot; <span class="reason">',
          e(row.reasonText),
          "</span></td></tr></tbody>",
        );
      }
    }
    if (grouping === "COMPANY" && companyCount > TOP_ROWS) {
      this.#add(
        '<tbody class="more fixed"><tr><td></td><td colspan="5">Showing the ',
        String(TOP_ROWS),
        " largest of ",
        String(companyCount),
        ' companies. <button type="button" class="show-more" hidden>Show more</button>',
        "</td></tr></tbody>",
      );
    }
    this.#add("</table>");
  }

  /**
   * A company row and, in a row of its own over the width of the table, its detail and contributions. The second row is
   * shown while the row is open, without any script.
   */
  #companyBlock(company: CompanyRow, rank: number, currency: string): void {
    const id = companyId(company.key);
    this.#add(
      '<tbody class="block company" data-index="',
      String(rank - 1),
      '"><tr id="',
      id,
      '" class="top"><td class="rank">',
      String(rank),
      "</td><td><details><summary>",
      e(company.label),
      "</summary></details></td>",
    );
    this.#amounts(company.direct, company.indirect, company.total, company.shareText, currency);
    this.#add('</tr><tr class="detail"><td></td><td colspan="5">');
    if (company.detail != null) this.#add('<p class="detail">', e(company.detail), "</p>");
    this.#add('<ul class="contrib sums">');
    for (const contribution of company.contributions as readonly ContributionRow[]) {
      this.#sourceLine(
        contribution.direct,
        e(contribution.sourceText),
        contribution.value,
        contribution.shareText,
        currency,
      );
    }
    this.#add("</ul></td></tr></tbody>");
  }

  /**
   * One source of a row. Its sum stands in the columns of the table: in its direct or indirect column, in the total
   * column and as a share. `text` is the escaped text of the source.
   */
  #sourceLine(direct: boolean, text: string, value: Dec, share: string | null, currency: string): void {
    const sum = `<span class="num">${e(plain(value, currency))}</span>`;
    const none = '<span class="num"></span>';
    this.#add(
      '<li class="',
      direct ? "direct" : "indirect",
      '"><span>',
      text,
      "</span>",
      direct ? sum : none,
      direct ? none : sum,
      sum,
      '<span class="num">',
      e(share ?? ""),
      "</span></li>",
    );
  }

  #amounts(direct: Dec, indirect: Dec, total: Dec, share: string | null, currency: string): void {
    this.#add(
      '<td class="num">',
      e(plain(direct, currency)),
      '</td><td class="num">',
      e(plain(indirect, currency)),
      '</td><td class="num">',
      e(plain(total, currency)),
      '</td><td class="num">',
      e(share ?? ""),
      "</td>",
    );
  }

  /** The overlap matrix as a chart of the chart pane, in the same parts as the other charts. */
  #overlap(): void {
    const note = false;
    const model = LookThroughOverlapModel.of(this.#input.overlap);
    this.#add(
      '<figure class="chart funds-overlap" data-chart="overlap" data-guide="overlap"><div class="chart-head"><span class="chart-caption">',
      e(Texts.LookThroughChartOverlap),
      '</span></div><div class="chart-box">',
    );
    if (model.isEmpty()) this.#add('<p class="empty">', e(Texts.LookThroughOverlapNeedTwoFunds), "</p>");
    else {
      const n = model.size();
      const cell = 84;
      const labelWidth = 220;
      const width = labelWidth + (n - 1) * cell + 4;
      const height = (n - 1) * cell + 40;
      // scaled into the box; many funds keep a readable cell size and scroll inside the box
      this.#add(
        '<svg class="matrix" style="min-width:',
        String(labelWidth + (n - 1) * 48),
        "px;min-height:",
        String((n - 1) * 48 + 24),
        'px" viewBox="0 0 ',
        String(width),
        " ",
        String(height),
        '" role="img" aria-label="',
        e(Texts.LookThroughChartOverlap),
        '">',
      );
      // lower triangle without diagonal: rows 1..n-1, columns 0..row-1
      for (let row = 1; row < n; row++) {
        const y = (row - 1) * cell;
        this.#label(0, y + cell / 2.0 + 4, labelWidth - 8, model.name(row), "mx-label");
        for (let column = 0; column < row; column++) {
          const c = model.cell(row, column)!;
          const x = labelWidth + column * cell;
          // on a dark cell the text takes the contrast colour and no halo
          const on = c.shade > DARK_CELL ? " on" : "";
          this.#add(
            "<g><title>",
            e(c.tooltip),
            '</title><rect class="mx-cell" style="--shade:',
            fraction(c.shade),
            '" x="',
            String(x + 1),
            '" y="',
            String(y + 1),
            '" width="',
            String(cell - 2),
            '" height="',
            String(cell - 2),
            '"/><text class="mx-text',
            on,
            '" x="',
            String(x + Math.trunc(cell / 2)),
            '" y="',
            String(y + Math.trunc(cell / 2)),
            '">',
            e(c.text),
            '</text><text class="mx-detail',
            on,
            '" x="',
            String(x + Math.trunc(cell / 2)),
            '" y="',
            String(y + Math.trunc(cell / 2) + 16),
            '">',
            e(c.detail),
            "</text></g>",
          );
        }
      }
      for (let column = 0; column < n - 1; column++) {
        const x = labelWidth + column * cell + 4;
        this.#label(x, (n - 1) * cell + 16, cell - 6, model.name(column), "mx-label");
      }
      this.#add("</svg>");
    }
    const excluded = model.excludedText();
    this.#add(
      '</div><p class="chart-legend">',
      excluded == null ? "&nbsp;" : e(excluded),
      "</p>",
      note ? '<p class="chart-note">&nbsp;</p>' : "",
      "</figure>\n",
    );
  }

  /** The Funds section: one row per held fund, largest first, and the overlap matrix of the funds. */
  #funds(company: Model, rows: readonly FundStatus[], unconfirmed: boolean): void {
    const input = this.#input;
    this.#add(
      '<section id="',
      Views.FUNDS,
      '" class="page-section"><h2>',
      Views.heading(Views.FUNDS),
      "</h2>\n",
      Guide.howTo(
        Views.FUNDS,
        GuideTexts.HowToFunds,
        company.summary.fundsText == null ? null : format(GuideTexts.HowToFundsExample, company.summary.fundsText),
      ),
    );
    const funds = fundRowsOf(input.result, company, rows);
    if (funds.length === 0) this.#add('<p class="empty">No fund is held.</p>');
    else {
      this.#fundTiles(company, funds);
      this.#add(
        '<div class="perf-scroll"><table class="funds"><thead><tr><th class="name">Fund</th><th class="chips">',
        e(Texts.PerformanceColSignals),
        '</th><th class="num">Value (',
        e(company.currencyCode),
        ')</th><th class="num">Share</th><th class="num">Companies</th>',
        '<th class="num">',
        e(Texts.LookThroughStatusColumnShare),
        '</th><th class="retrieved">',
        e(Texts.LookThroughStatusColumnRetrieved),
        '</th><th class="state">',
        e(Texts.LookThroughStatusColumnStatus),
        "</th></tr></thead>",
      );
      const uuids = new Map<string, string>();
      for (const contribution of input.result.contributions) {
        const key = identifiersText(asCompositionInstrument(contribution.origin.security).identifiers);
        if (!uuids.has(key)) uuids.set(key, contribution.origin.security.uuid);
      }
      for (const fund of funds) {
        const status = fund.status;
        const uuid = uuids.get(identifiersText(status.reference.fund.identifiers));
        const chips = uuid === undefined ? [] : ReviewModule.chips(signalsOfFund(input.signals, uuid));
        this.#statusRow(
          status,
          unconfirmed,
          8,
          ReviewModule.chipCell(chips),
          `<td class="num">${e(fund.valueText)}</td><td class="num">${e(fund.shareText)}</td><td class="num">${
            e(unconfirmed ? "–" : fund.companiesText)
          }</td><td class="num">${e(unconfirmed ? "–" : fund.lookedThroughText)}</td><td>${
            e(unconfirmed ? "" : status.retrievedDateText ?? "")
          }</td>`,
        );
      }
      this.#add("</table></div>\n");
      this.#overlap();
    }
    this.#add("</section>\n");
  }

  /** The key figures of the Funds view, in the tile style of the other views (spec "Key figure tiles"). */
  #fundTiles(company: Model, funds: readonly { readonly value: Dec | null }[]): void {
    const value = funds.reduce((sum, f) => f.value == null ? sum : sum.plus(f.value), new Dec(0));
    const pairs = this.#input.signals.kinds.find((k) => k.kind === "FUND_DUPLICATION");
    this.#add('<div class="summary" id="funds-figures"><dl>');
    this.#item(Texts.FundsTileCount, String(funds.length), null, "", false);
    this.#item(Texts.FundsTileValue, formatAmount(value, company.currencyCode), null, "", false);
    if (pairs != null && pairs.reason == null) {
      this.#item(
        Texts.FundsTileOverlap,
        String(kindResult(this.#input.signals, "FUND_DUPLICATION").signals.length),
        null,
        ReviewModule.thresholdText("FUND_DUPLICATION"),
        false,
      );
    }
    this.#add("</dl></div>\n");
  }

  /** The key figures of the Data quality view, in the tile style of the other views. */
  #qualityTiles(model: Model, quality: DataQuality): void {
    const s = model.summary;
    this.#add('<div class="summary" id="quality-figures"><dl>');
    this.#item(Texts.LookThroughSummaryResolved, s.resolvedText ?? "–", null, "", false);
    if (s.fundsText != null) this.#item(Texts.QualityTileFunds, s.fundsText, null, "", false);
    this.#item(Texts.QualityTileStatus, quality.problemText ?? Texts.QualityTileNoProblem, null, "", quality.attention);
    this.#add("</dl></div>\n");
  }

  /** The data status: the outcome of the run, storage and provider lines, and securities still unclassified. */
  #dataStatus(company: Model, rows: readonly FundStatus[], unconfirmed: boolean): void {
    const input = this.#input;
    const status = input.dataStatus;
    const clock = { now: () => new Date(input.generatedAt), zone: input.zone };
    const summary = summaryRow(rows, clock);
    let rowText = unconfirmed
      ? "Provider data not used: local storage not confirmed"
      : summary?.text ?? "No funds to break down";
    if (input.pendingLookups > 0) {
      rowText += ` · ${input.pendingLookups} lookup(s) pending for a later run` +
        (input.nextAttempt == null ? "" : `, next attempt ${this.#time(input.nextAttempt)}`);
    }
    const warning = unconfirmed || (summary?.warning ?? false);
    this.#add(
      '<div class="status"><details id="data-status"><summary class="',
      warning ? "warning" : "",
      '"',
      summary == null ? "" : ` title="${e(summary.tooltip)}"`,
      ">",
      warning ? "&#9888; " : "",
      e(rowText),
      "</summary>",
    );
    // the tooltip of the closed row, as text once the data status is open
    if (summary != null && !isBlank(summary.tooltip)) {
      this.#add('<p class="status-explanation">', e(summary.tooltip), "</p>");
    }
    const companyData = input.provider === "ENABLED"
      ? companyText(input.attributes.progress, input.generatedAt, input.zone)
      : null;
    const line = summaryLine(status, companyData, company.assumedCompanies);
    this.#add(
      '<div class="status-line"><span title="',
      e(line.tooltip),
      '">',
      e(line.text),
      "</span>",
      isBlank(line.tooltip) ? "" : hint(line.tooltip),
      "</div>",
    );
    if (input.budget != null) {
      const usage = input.budget;
      const full = exhausted(usage);
      this.#add(
        '<p class="',
        full ? "status-warning" : "status-line",
        '" id="budget">',
        full ? "&#9888; " : "",
        e(
          `Provider requests: ${usage.used} of ${usage.capacity} units used in the last 24 hours` +
            (full
              ? "; remaining lookups wait" +
                (usage.oldestExpiresAt == null ? "" : " until " + this.#time(usage.oldestExpiresAt))
              : ""),
        ),
        "</p>",
      );
    }
    if (input.provider === "ENABLED") {
      if (line.warningText != null) {
        this.#add(
          '<div class="status-warning"><span title="',
          e(line.warningTooltip ?? ""),
          '">&#9888; ',
          e(line.warningText),
          "</span>",
          line.warningTooltip != null && !isBlank(line.warningTooltip) ? hint(line.warningTooltip) : "",
          "</div>",
        );
      }
    } else if (status.limitationText != null) {
      this.#add('<p class="status-warning">&#9888; ', e(status.limitationText), "</p>");
    }
    const securities = unclassified(input.result, rows);
    if (securities.length > 0) {
      this.#add(
        '<table class="securities"><thead><tr><th class="name">',
        e(Texts.LookThroughStatusColumnFund),
        '</th><th class="state">',
        e(Texts.LookThroughStatusColumnStatus),
        "</th></tr></thead>",
      );
      for (const security of securities) this.#statusRow(security, unconfirmed, 2, "", "");
      this.#add("</table>");
    }
    this.#add("</details></div>\n");
  }

  /**
   * One row of the fund table or of the unclassified securities: name with its details, the cell of the signal chips (they
   * are links, so they stay outside the summary), the given middle cells, and the status last.
   */
  #statusRow(fund: FundStatus, unconfirmed: boolean, columns: number, chipCell: string, middleCells: string): void {
    const health = unconfirmed ? "NONE" : fund.health;
    const statusText = unconfirmed ? "Not looked up: local storage not confirmed" : fund.statusText +
      (fund.netCashText == null ? "" : ", " + fund.netCashText.charAt(0).toLowerCase() + fund.netCashText.substring(1));
    const tooltip: string[] = [];
    if (!unconfirmed) {
      if (fund.explanation != null) tooltip.push(fund.explanation);
      tooltip.push(fund.attemptText);
      for (
        const text of [
          fund.retryText,
          fund.providerRefreshedText,
          fund.holdingsText,
          fund.freshnessText,
          fund.sourceDataText,
          fund.denominatorText,
          fund.nettingText,
          fund.netCashText,
        ]
      ) {
        if (text != null) tooltip.push(text);
      }
    }
    const lines = tooltip.filter((text) => !isBlank(text));
    const icon = { OK: "&#10003;", WARNING: "&#9888;", ERROR: "&#10007;", PENDING: "&#8987;", NONE: "&#8211;" }[health];
    // the name cell is cut off with an ellipsis, so its own tooltip starts with the full name
    this.#add(
      '<tbody><tr class="top" title="',
      e(lines.join("\n")),
      '"><td title="',
      e([fund.fundLabel, ...lines].join("\n")),
      '">',
    );
    if (lines.length === 0) this.#add(e(fund.fundLabel));
    else this.#add("<details><summary>", e(fund.fundLabel), "</summary></details>");
    this.#add(
      "</td>",
      chipCell,
      middleCells,
      `<td class="health-${health.toLowerCase()}">`,
      icon,
      " ",
      e(statusText),
      "</td></tr>",
    );
    if (lines.length > 0) {
      this.#add(`<tr class="detail"><td colspan="${columns}"><ul class="contrib">`);
      for (const text of lines) this.#add("<li>", e(text), "</li>");
      this.#add("</ul></td></tr>");
    }
    this.#add("</tbody>");
  }

  #json(models: ReadonlyMap<Grouping, Model>): Map<string, Out> {
    const input = this.#input;
    const json = new Map<string, Out>();
    json.set("generatedAt", input.generatedAt);
    json.set("version", input.version);
    json.set(
      "guide",
      object([["steps", Guide.stepsJson()], ["labels", Guide.labelsJson()], ["news", Guide.newsJson()]]),
    );
    const company = models.get("COMPANY")!;
    json.set("valuationDate", company.valuationDate);
    json.set("currency", company.currencyCode);
    json.set("providerData", input.provider.toLowerCase());
    json.set("pendingLookups", input.pendingLookups);
    json.set("topRows", TOP_ROWS);
    if (company.denominator != null) json.set("denominator", company.denominator.amount);
    json.set("headings", object(GROUPINGS.map((grouping) => [grouping, heading(grouping)] as const)));

    // companies in rank order: [id, label, direct, indirect, detail, [[source, value, direct], ...]]
    const rows: Out[] = [];
    for (const c of this.#companies) {
      // the detail enters the string table before the sources of the contributions, as in Java
      const detail = c.detail == null ? -1 : this.#string(c.detail);
      const contributions: Out[] = [];
      for (const contribution of c.contributions) {
        contributions.push([
          this.#string(contribution.sourceText),
          amountOf(contribution.value),
          contribution.direct ? 1 : 0,
        ]);
      }
      rows.push([
        companyId(c.key),
        c.label,
        amountOf(c.direct),
        amountOf(c.indirect),
        detail,
        contributions,
      ]);
    }
    json.set("c", rows);

    // members of each group: [company index, factor, detail]; factor below 1 splits by revenue
    const groups = new Map<string, Out>();
    for (const [grouping, model] of models) {
      if (grouping === "COMPANY") continue;
      const list: Out[] = [];
      for (const row of model.rows) {
        if (row.kind !== "GROUP") continue;
        const members: Out[] = [];
        for (const member of (row as GroupRow).companies) {
          const index = this.#companyIndex.get(identity(member.key));
          if (index === undefined) continue;
          const full = this.#companies[index].total;
          const factor = full.isZero() ? 1 : member.total.div(full).toDecimalPlaces(8, Dec.ROUND_HALF_UP).toNumber();
          members.push([
            index,
            // parity: Java's conditional of an int and a double is a double, so 1 is written 1.0
            double(Math.abs(factor - 1) < 1e-9 ? 1 : factor),
            member.detail == null ? -1 : this.#string(member.detail),
          ]);
        }
        list.push(members);
      }
      groups.set(grouping, list);
    }
    json.set("g", groups);

    // members of merged treemap tiles, by grouping and group ("all" in the company view)
    const merged = new Map<string, Out>();
    for (const [grouping, byZoom] of this.#mergedMembers) {
      merged.set(grouping, new Map<string, Out>([...byZoom].map(([zoom, indexes]) => [zoom, indexes])));
    }
    json.set("m", merged);
    json.set("minTileArea", double(MIN_TILE_AREA));
    json.set("chartWidth", CHART_WIDTH);
    json.set("chartHeight", TREEMAP_HEIGHT);
    json.set("s", [...this.#stringIndex.keys()]);
    return json;
  }
}

/** The identifiers of an instrument as one text, to tell instruments apart. */
const identifiersText = (identifiers: Readonly<Record<string, string>>): string =>
  JSON.stringify(Object.keys(identifiers).sort().map((name) => [name, identifiers[name]]));

/** Renders the page; `besideNewPage` adds the link to the new page. */
export function render(input: PageInput, besideNewPage = false): string {
  return new PageWriterImpl(input, besideNewPage).page();
}

/** The classic page in an output directory: `CLASSIC` beside the new page, else `PAGE`. */
export function classic(outputDir: string): string {
  const beside = join(outputDir, CLASSIC);
  try {
    Deno.statSync(beside);
    return beside;
  } catch (e) {
    if (!(e instanceof Deno.errors.NotFound)) throw e;
    return join(outputDir, PAGE);
  }
}

/**
 * Renders and replaces the page atomically: as `CLASSIC` with a link to the new page when the new page is written
 * beside it, else as `PAGE`.
 */
export function write(outputDir: string, input: PageInput, besideNewPage = false): void {
  const name = besideNewPage ? CLASSIC : PAGE;
  const html = new TextEncoder().encode(render(input, besideNewPage));
  AtomicFiles.write(join(outputDir, name), html);
}

/** For tests: the settings that the page may name. */
export const namedSettings = (): ReadonlySet<string> => new Set([KEY_SETTING, CONFIRMATION]);
