// Port of io.portfoliolens.page.PerformanceSection: the Performance view (design D7). All formatting happens here once: the
// figures of each period become small tables of finished text with a sort key per cell. The server writes every
// available period as a variant of one stacked panel, so the script only switches which variant is visible and sorts
// rows. Signs are text (`+` and the minus sign); colour is not used for them.
//
// The pure part (the comparison of a period, the drivers, the kind excess, the labels) is `performance_facts.ts`, which
// the page facts read too; the text formats are `performance_format.ts`. This file holds the table model, the panels and
// the markup.
import type { InstrumentBenchmark, PeriodBenchmark } from "../core/benchmark_comparison.ts";
import { Dec } from "../core/decimal.ts";
import type { InstrumentResult, PeriodResult } from "../core/performance_analysis.ts";
import type { PeriodKind } from "../core/performance_periods.ts";
import { signalsOfInstrument, signalsOfLot } from "../core/review_signals.ts";
import type { Result as Signals } from "../core/review_signals.ts";
import type { InstrumentKind } from "../core/instrument_kind.ts";
import { costs } from "../source/pp_model.ts";
import { compact } from "../data/page_data_writer.ts";
import type { Out } from "../job/gson.ts";
import * as Charts from "./charts.ts";
import { cellBar, Domain } from "./charts.ts";
import { markTerms } from "./guide_marks.ts";
import { escape as e, hint, scriptJson } from "./html.ts";
import { name as levelName } from "./level_words.ts";
import * as LevelWords from "./level_words.ts";
import { format } from "./message_format.ts";
import {
  amount,
  costRow,
  figure,
  percent,
  plainString,
  points,
  signed,
  signedFigure,
  signum,
  viewLink,
} from "./performance_format.ts";
import {
  type Compare,
  compareOf,
  type Drivers,
  driversBenchmark,
  kindExcesses,
  LABELS,
  valueChange,
} from "./performance_facts.ts";
import { benchmarkLabel, comparedUpTo, growthOf as _growthOf, type PerformanceInput } from "./performance_input.ts";
import { type Chip, chips as chipsOf, countChip } from "./review_section.ts";
import * as Texts from "./texts.ts";
import { Values } from "./values.ts";
import { PERFORMANCE_ID } from "./views.ts";

export const ID = PERFORMANCE_ID;
export const SUB_BRIDGE = "bridge";
export const SUB_KINDS = "kinds";
export const SUB_LOTS = "lots";
const RANKED = 5;
const ZERO = new Dec(0);
const NONE = "–";

// ---- the table model

/** A finished cell: its text, a sort key (a plain number, or text for text columns), markers and signal chips. */
export interface Cell {
  readonly text: string;
  readonly sort: string | null;
  readonly marks: readonly string[];
  readonly chips: readonly Chip[];
  /** The custom properties of a bar behind the value (`Charts.cellBar`), or null. */
  readonly bar: string | null;
}

export const cell = (
  text: string,
  sort: string | null = null,
  marks: readonly string[] = [],
  chips: readonly Chip[] = [],
  bar: string | null = null,
): Cell => ({ text, sort, marks, chips, bar });

/** The cell with a bar behind its value. */
export const withBar = (c: Cell, style: string | null): Cell => ({ ...c, bar: style });

export const textCell = (text: string): Cell => cell(text);
export const noneCell = (): Cell => cell(NONE);

/**
 * The kind of a column. It decides the fixed width of the column (design D5): the widths are `ch` values in `Style`,
 * resolved at the weight and size of the header, so they do not depend on the cells. The name column takes the rest of
 * the width.
 */
export type Fit =
  | "NAME"
  | "RANK"
  | "COUNT"
  | "AMOUNT"
  | "AMOUNT_MARKED"
  | "PERCENT"
  | "POINTS"
  | "DATE"
  | "CHIPS"
  | "BAR_AMOUNT";

interface FitInfo {
  readonly css: string;
  readonly numeric: boolean;
  readonly width: string;
}

const FITS: Readonly<Record<Fit, FitInfo>> = {
  NAME: { css: "name", numeric: false, width: "--w-name" },
  RANK: { css: "rank", numeric: false, width: "--w-rank" },
  COUNT: { css: "cnt", numeric: true, width: "--w-cnt" },
  AMOUNT: { css: "amt", numeric: true, width: "--w-amt" },
  AMOUNT_MARKED: { css: "amtm", numeric: true, width: "--w-amtm" },
  PERCENT: { css: "pct", numeric: true, width: "--w-pct" },
  POINTS: { css: "pp", numeric: true, width: "--w-pp" },
  DATE: { css: "date", numeric: false, width: "--w-date" },
  CHIPS: { css: "chips", numeric: false, width: "--w-chips" },
  // an amount with a bar behind it; the column takes the rest of the width with the name
  BAR_AMOUNT: { css: "bara", numeric: true, width: "--w-amt" },
};

/** A column; `meaning` marks figures whose sign means good or bad for the user, shown in the colour of their sign. */
export interface Col {
  readonly label: string;
  readonly fit: Fit;
  readonly sortable: boolean;
  readonly meaning: boolean;
}

export const col = (label: string, fit: Fit, sortable: boolean): Col => ({ label, fit, sortable, meaning: false });

/** A column of figures whose sign means good or bad. */
export const signedCol = (label: string, fit: Fit, sortable: boolean): Col => ({
  label,
  fit,
  sortable,
  meaning: true,
});

/** The class list of the header and the cells of the column. */
export const colClasses = (c: Col): string =>
  (FITS[c.fit].numeric ? "num " + FITS[c.fit].css : FITS[c.fit].css) +
  (c.meaning ? " sig" : "");

/** A row; `cls` may be empty. A row with `detail` opens in place and shows that text, one figure per line, below it. */
export interface Row {
  readonly cls: string;
  readonly cells: readonly Cell[];
  readonly detail: string | null;
}

export const row = (cls: string, cells: readonly Cell[], detail: string | null = null): Row => ({
  cls,
  cells,
  detail,
});

/**
 * `fixed` rows that stay below the others when the table is sorted; `sortCol` the column the rows are ordered by, or
 * -1; `chips` whether the first cell shows the count chip of its signals at its end; `sold` rows of instruments sold in
 * the period, a group of their own after the others (design D7); `lead` sentences between the heading and the table.
 */
export interface Table {
  readonly id: string;
  readonly title: string;
  readonly hint: string;
  readonly unit: string;
  readonly empty: string;
  readonly cols: readonly Col[];
  readonly rows: readonly Row[];
  readonly fixed: readonly Row[];
  readonly sortCol: number;
  readonly sortDir: string;
  readonly chips: boolean;
  readonly sold: readonly Row[];
  readonly lead: readonly string[];
}

export const table = (
  id: string,
  title: string,
  hint: string,
  unit: string,
  empty: string,
  cols: readonly Col[],
  rows: readonly Row[],
  fixed: readonly Row[],
  sortCol: number,
  sortDir: string,
  chips: boolean,
  sold: readonly Row[] = [],
  lead: readonly string[] = [],
): Table => ({ id, title, hint, unit, empty, cols, rows, fixed, sortCol, sortDir, chips, sold, lead });

/** A key figure; `signed` when its sign means good or bad for the user (guide "Meaning markers"). */
export interface Item {
  readonly label: string;
  readonly value: string;
  readonly note: string;
  readonly hint: string;
  readonly signed: boolean;
}

const item = (label: string, value: string, note: string, hint: string, signed = false): Item => ({
  label,
  value,
  note,
  hint,
  signed,
});

/**
 * One period. The instrument table belongs to the Performance view, the bridge and the kinds to its sub-tabs and the
 * rankings to the Overview.
 */
export interface Panel {
  readonly kind: PeriodKind;
  readonly label: string;
  readonly range: string;
  readonly compareRange: string | null;
  readonly items: readonly Item[];
  readonly notice: string;
  readonly instruments: Table;
  readonly bridge: Table;
  readonly kinds: Table;
  readonly rankings: readonly Table[];
  readonly compare: Compare;
}

// ---- formats

/** The tab label of a period. */
export const periodLabel = (kind: PeriodKind): string => LABELS[kind];

const money = (value: Dec): Cell => cell(amount(value, true), plainString(value));

const moneyOf = (value: Dec | null): Cell => value == null ? noneCell() : money(value);

const pct = (value: Dec | null): Cell => value == null ? noneCell() : cell(percent(value, true), plainString(value));

const pctPlain = (value: Dec | null): Cell =>
  value == null ? noneCell() : cell(percent(value, false), plainString(value));

const pts = (value: Dec | null): Cell => value == null ? noneCell() : cell(points(value), plainString(value));

const plain = (text: string, sort: string): Cell => cell(text, sort);

const unitOf = (currency: string): string => format(Texts.PerformanceAmountsIn, currency);

/** The rows with a bar behind the values of one column, scaled to the largest absolute value of the column in these rows (design D4). Cells without a value keep no bar. */
export function withBars(rows: readonly Row[], column: number, colour: string | null): Row[] {
  const sortValue = (c: Cell): number | null => {
    if (c.sort == null) return null;
    // Double.parseDouble: the whole text must be a number
    const parsed = Number(c.sort.trim());
    return c.sort.trim() === "" || Number.isNaN(parsed) ? null : parsed;
  };
  const values: number[] = [];
  for (const r of rows) {
    const value = sortValue(r.cells[column]);
    if (value != null) values.push(value);
  }
  const domain = Domain.of(values);
  return rows.map((r) => {
    const c = r.cells[column];
    const value = sortValue(c);
    if (value == null) return r;
    const cells = [...r.cells];
    cells[column] = withBar(c, colour == null ? cellBar(domain, value) : cellBar(domain, 0, value, colour));
    return row(r.cls, cells, r.detail);
  });
}

/** The comparison of the period since the first trade opens after it, in plain words; names gold when it is compared. */
export const comparisonReason = (panel: Panel): string =>
  panel.compare.gold != null ? Texts.PerformanceComparisonStartsLaterGold : Texts.PerformanceComparisonStartsLater;

// ---- the model

const sold = (item: InstrumentResult): boolean => {
  if (item.incomplete) return false;
  if (item.lots.length > 0) return item.lots.every((l) => !l.open);
  const valuation = item.performance.valuation;
  return valuation == null ? false : valuation.shares.isZero() && valuation.closingValue.isZero();
};

/** The day a sold position was closed: the end of its last lot, else of its holding window. */
const soldOn = (item: InstrumentResult): string | null => {
  if (item.lots.length > 0) return item.lots.map((l) => l.end).reduce((a, b) => b > a ? b : a);
  return item.holdingWindow?.end ?? null;
};

const ranked = (result: PeriodResult): InstrumentResult[] => result.instruments.filter((i) => !i.shortHolding);

const byUuidOf = (benchmark: PeriodBenchmark): Map<string, InstrumentBenchmark> =>
  new Map(benchmark.instruments.map((i) => [i.uuid, i]));

const kindLabel = (kind: InstrumentKind): string => {
  switch (kind) {
    case "FUND":
      return Texts.PerformanceKindFund;
    case "SHARE":
      return Texts.PerformanceKindShare;
    case "OTHER":
      return Texts.PerformanceKindOther;
  }
};

const dateOf = (text: string): string => Values.Date.format(text);

// ---- HTML of a table

/** The minimum width of a table: its columns at their fixed widths and the name columns at a minimum. */
const minWidth = (t: Table): string => "calc(" + t.cols.map((c) => `var(${FITS[c.fit].width})`).join(" + ") + ")";

/** As above; with a view the heading line ends with a link to it. */
export function tableHtml(out: string[], t: Table, idPrefix: string, view = ""): void {
  if (!tableHead(out, t, idPrefix, view)) return;
  tableBody(out, t);
}

/**
 * The block of a table up to and with its header row; false when the table is empty and its message closed the block
 * instead.
 */
function tableHead(out: string[], t: Table, idPrefix: string, view: string): boolean {
  // the heading is text; the link to its view is a control of its own at the end of the heading line
  out.push(
    `<div class="perf-block" id="perf-${idPrefix}${t.id}" data-guide="${t.id}"><h3>${e(t.title)}${
      t.hint === "" ? "" : hint(t.hint)
    }${view === "" ? "" : viewLink(view)}</h3>`,
  );
  if (t.rows.length === 0 && t.fixed.length === 0 && t.empty !== "") {
    out.push(`<p class="empty">${e(t.empty)}</p></div>`);
    return false;
  }
  for (const sentence of t.lead) out.push(`<p>${e(sentence)}</p>`);
  if (t.unit !== "") out.push(`<p class="table-unit">${e(t.unit)}</p>`);
  out.push(
    `<div class="perf-scroll"><table class="perf" data-id="${t.id}" style="min-width:${minWidth(t)}"><thead><tr>`,
  );
  t.cols.forEach((c, i) => {
    out.push(`<th class="${colClasses(c)}" title="${e(c.label)}"`);
    if (c.sortable) {
      // the number is the column's place among the data columns, so it does not depend on the chip column
      out.push(` data-sort="${i}" tabindex="0"`);
      if (i === t.sortCol) {
        out.push(
          ` data-dir="${t.sortDir}" aria-sort="${t.sortDir === "asc" ? "ascending" : "descending"}"`,
        );
      }
    }
    out.push(`>${e(c.label)}</th>`);
  });
  out.push("</tr></thead>");
  return true;
}

/** The bodies of a table and the end of its block; the script's `Lens.perfTable` writes the same. */
function tableBody(out: string[], t: Table): void {
  out.push("<tbody>");
  rowsHtml(out, t, t.rows);
  out.push("</tbody>");
  // sold instruments: a group of their own, sorted within it (design D7)
  if (t.sold.length > 0) {
    out.push(
      `<tbody class="sold"><tr class="group"><td colspan="${t.cols.length}">${e(Texts.PerformanceSoldGroup)}</td></tr>`,
    );
    rowsHtml(out, t, t.sold);
    out.push("</tbody>");
  }
  if (t.fixed.length > 0) {
    out.push('<tbody class="fixed">');
    rowsHtml(out, t, t.fixed);
    out.push("</tbody>");
  }
  out.push("</table></div></div>");
}

/**
 * A table as data for the script, which writes the same markup as `tableBody` (change more-periods, design D2): the
 * finished head, the column classes and every cell as text, sort key, markers, chip and bar.
 */
export function tableData(t: Table, idPrefix: string): Map<string, Out> {
  const out = new Map<string, Out>();
  const head: string[] = [];
  if (!tableHead(head, t, idPrefix, "")) {
    out.set("html", markTerms(head.join("")));
    return out;
  }
  // the guide's term marks also apply to the periods the script builds later
  out.set("head", markTerms(head.join("")));
  out.set("cols", t.cols.map((c) => [colClasses(c), c.sortable, c.fit === "NAME"]));
  out.set("chips", t.chips);
  out.set("rows", rowsData(t, t.rows));
  out.set("sold", rowsData(t, t.sold));
  out.set("soldLabel", Texts.PerformanceSoldGroup);
  out.set("fixed", rowsData(t, t.fixed));
  return out;
}

function rowsData(t: Table, rows: readonly Row[]): Out[] {
  return rows.map((r) => [
    r.cls,
    r.detail,
    r.cells.map((c) => [c.text, c.sort, [...c.marks], t.chips ? countChip(c.chips) : "", c.bar]),
  ]);
}

function rowsHtml(out: string[], t: Table, rows: readonly Row[]): void {
  for (const r of rows) {
    out.push(r.cls === "" ? "<tr>" : `<tr class="${r.cls}">`);
    r.cells.forEach((c, i) => {
      const column = t.cols[i];
      out.push(`<td class="${colClasses(column)}${c.bar == null ? '"' : ` bar" style="${c.bar}"`}`);
      if (column.sortable && c.sort != null) out.push(` data-v="${e(c.sort)}"`);
      if (column.fit === "NAME") out.push(` title="${e(c.text)}"`);
      out.push(">");
      if (column.fit === "NAME" && (c.marks.length > 0 || t.chips || r.detail != null)) {
        // the count chip and the markers float at the end of the cell and the name truncates before them, without a
        // wrapper element; floated right, they come in reverse order
        if (t.chips) out.push(countChip(c.chips));
        for (const mark of [...c.marks].reverse()) out.push(`<span class="mark">${e(mark)}</span>`);
        // a row with details opens in place; its name is the control (spec "Disclosure control")
        out.push(r.detail == null ? e(c.text) : `<details><summary>${e(c.text)}</summary></details>`);
      } else {
        out.push(column.meaning && !costRow(r.cls) ? signed(c.text) : e(c.text));
        for (const mark of c.marks) out.push(`<span class="mark">${e(mark)}</span>`);
      }
      out.push("</td>");
    });
    out.push("</tr>");
    if (r.detail != null) {
      out.push(`<tr class="detail"><td class="dtext" colspan="${t.cols.length}">${e(r.detail)}</td></tr>`);
    }
  }
}

/** The period heading, its key figures and its notice. */
function panelHead(out: string[], panel: Panel): void {
  out.push(`<h3 class="perf-period">${e(panel.label)}<span class="perf-range">${e(panel.range)}</span></h3>`);
  out.push('<div class="summary perf-summary"><dl>');
  for (const i of panel.items) {
    out.push(
      `${i.value === Texts.PerformanceNotAvailable ? '<div class="na"><dt>' : "<div><dt>"}${e(i.label)}</dt><dd><span>${
        i.signed ? signedFigure(i.value) : figure(i.value)
      }</span>${i.hint === "" ? "" : hint(i.hint)}${i.note === "" ? "" : `<small>${e(i.note)}</small>`}</dd></div>`,
    );
  }
  out.push("</dl></div>");
  // the benchmark figures open later than the own figures above (change lead-card-comparison-start)
  if (panel.compareRange != null) out.push(`<p class="view-notice">${e(comparisonReason(panel))}</p>`);
  if (panel.notice !== "") out.push(`<p class="view-notice">${e(panel.notice)}</p>`);
}

const panelHtml = (out: string[], panel: Panel): void => {
  panelHead(out, panel);
  tableHtml(out, panel.instruments, panel.kind + "-");
};

/**
 * The Performance view for one run. `cashShare` the cash share of the portfolio value, shown with the comparison from
 * 5 % on (change benchmark-best-practice, D8).
 */
export class PerformanceSection {
  readonly #input: PerformanceInput;
  readonly #signals: Signals;
  readonly #panels: Panel[] = [];
  readonly #defaultKind: PeriodKind;
  readonly #lots: Table | null;
  readonly #cashShare: Dec | null;

  constructor(input: PerformanceInput, signals: Signals, cashShare: Dec | null = null) {
    this.#input = input;
    this.#signals = signals;
    this.#cashShare = cashShare;
    if (input.state === "OK") {
      for (const result of input.results) this.#panels.push(this.#panel(result, this.benchmarkOf(result)));
    }
    this.#defaultKind = this.#chooseDefault();
    this.#lots = input.state === "OK" && input.benchmarks.length > 0 ? this.#lotsTable() : null;
  }

  /** " · cash 8% of the value, ..." when cash is at least 5 % of the value, else empty. */
  cashNote(): string {
    const share = this.#cashShare;
    if (share == null || share.lt("0.05")) return "";
    return " · " + format(
      Texts.BenchmarkCashShare,
      share.mul(100).toDecimalPlaces(0, Dec.ROUND_HALF_UP).toFixed(0) + "%",
    );
  }

  /** Whether there is anything to switch between. */
  hasPanels(): boolean {
    return this.#panels.length > 0;
  }

  #chooseDefault(): PeriodKind {
    for (const wanted of ["ONE_YEAR", "SINCE_FIRST_TRADE"] as const) {
      for (const panel of this.#panels) if (panel.kind === wanted) return wanted;
    }
    return this.#panels.length === 0 ? "ONE_YEAR" : this.#panels[0].kind;
  }

  benchmarkOf(result: PeriodResult): PeriodBenchmark | null {
    return this.#input.benchmarks.find((b) => b.period.kind === result.period.kind) ?? null;
  }

  // ---- model

  #panel(result: PeriodResult, benchmark: PeriodBenchmark | null): Panel {
    const input = this.#input;
    const kind = result.period.kind;
    const items: Item[] = [];
    const perf = result.performance;
    // the time-weighted return names its basis (change fair-benchmark, D4)
    items.push(
      item(
        Texts.PerformanceTtwror,
        perf.ttwror == null ? Texts.PerformanceNotAvailable : percent(perf.ttwror, true),
        Texts.PerformanceAfterTaxes,
        Texts.PerformanceTtwrorHint,
        true,
      ),
    );
    items.push(
      item(
        Texts.PerformanceIrr,
        perf.irr == null ? Texts.PerformanceNotAvailable : percent(perf.irr, true),
        "",
        Texts.PerformanceIrrHint,
        true,
      ),
    );
    items.push(
      item(
        Texts.PerformanceChange,
        input.reportingCurrency + " " + amount(result.performanceChange, true),
        "",
        Texts.PerformanceChangeHint,
        true,
      ),
    );
    const benchmarkReturn = benchmark?.benchmarkReturn ?? null;
    let notice = "";
    // the level of the gap before taxes: one for the lead card, the excess figure and the Strategy verdict (change
    // add-excess-levels)
    const compare = compareOf(input, result, benchmark);
    const reading = compare.reading;
    if (benchmarkReturn != null) {
      // the benchmark is named, with the kind of its return (spec "Performance summary")
      const label = benchmarkLabel(input);
      const named = label == null ? "" : format(Texts.PerformanceBenchmarkNamed, label);
      const stale = input.benchmarkState === "STALE"
        ? (input.benchmarkLastPriceDate == null
          ? ""
          : format(Texts.PerformanceBenchmarkPrices, dateOf(input.benchmarkLastPriceDate)))
        : "";
      const note = stale === "" ? named : named === "" ? stale : named + " · " + stale;
      items.push(
        item(Texts.PerformanceBenchmarkReturn, percent(benchmarkReturn, true), note, Texts.PerformanceBenchmarkCaveat),
      );
      // the two returns the difference is taken from, so "pp" explains itself both sides before taxes (change
      // benchmark-best-practice, D1, D9); the cash the benchmark does not hold
      const vs = (benchmark!.portfolioBeforeTax == null ? "" : format(
        Texts.PerformanceExcessBasis,
        percent(benchmark!.portfolioBeforeTax, true),
        percent(benchmarkReturn, true),
      )) + this.cashNote();
      // the level in words next to the figure; an about-level gap keeps its sign and stays plain (guide "Meaning
      // markers"), the explanation of the usual swing is in its hint
      const levelNote = reading == null ? "" : levelName(reading.level);
      items.push(
        item(
          Texts.PerformanceExcessReturn,
          benchmark!.excess == null ? Texts.PerformanceNotAvailable : points(benchmark!.excess),
          levelNote === "" ? vs : vs === "" ? levelNote : vs + " · " + levelNote,
          reading == null
            ? Texts.PerformanceExcessReturnHint
            : Texts.PerformanceExcessReturnHint + " " + LevelWords.explanation(reading),
          reading == null ? true : reading.level !== "ABOUT_LEVEL",
        ),
      );
    } else if (input.benchmarks.length > 0) {
      // the benchmark has prices, but not for this period: the same tiles as in every other period, muted, with the
      // reason, so switching periods moves nothing (spec "Same key figures in every period")
      const reason = input.benchmarkState === "OK"
        ? Texts.PerformanceBenchmarkNotCoveredShort
        : this.#benchmarkNotice();
      items.push(item(Texts.PerformanceBenchmarkReturn, Texts.PerformanceNotAvailable, reason, ""));
      items.push(item(Texts.PerformanceExcessReturn, Texts.PerformanceNotAvailable, "", ""));
    } else notice = this.#benchmarkNotice();
    const withBenchmark = benchmarkReturn != null ? benchmark : null;
    // what lifts and drags against the benchmark comes before the contributors (spec "Largest contributors")
    const rankings: Table[] = [];
    const drivenBy = driversBenchmark(benchmark);
    if (drivenBy != null) rankings.push(this.#excessRanking(result, drivenBy));
    rankings.push(this.#contributors(result));
    const range = dateOf(perf.openingDate) + " to " + dateOf(perf.closingDate);
    // since the first trade the money comparison opens on the comparison start when it is later (change
    // lead-card-comparison-start); the own figures keep the whole history
    const compareRange = kind === "SINCE_FIRST_TRADE" && compare.beforeTax != null && input.comparisonStart != null
      ? dateOf(input.comparisonStart) + " to " + dateOf(perf.closingDate)
      : null;
    return {
      kind,
      label: LABELS[kind],
      range,
      compareRange,
      items,
      notice,
      instruments: this.#instruments(result, withBenchmark),
      bridge: this.#bridge(result),
      kinds: this.#kinds(result, withBenchmark),
      rankings,
      compare,
    };
  }

  #benchmarkNotice(): string {
    const input = this.#input;
    switch (input.benchmarkState) {
      case "NOT_CONFIGURED":
        return Texts.PerformanceBenchmarkNotConfigured;
      case "NO_KEY":
        return Texts.PerformanceBenchmarkNoKey;
      case "NOT_CONFIRMED":
        return Texts.PerformanceBenchmarkNotConfirmed;
      case "UNKNOWN_CURRENCY":
        return Texts.PerformanceBenchmarkUnknownCurrency;
      case "UNAVAILABLE":
        return Texts.PerformanceBenchmarkUnavailable;
      case "STALE":
        return input.benchmarkLastPriceDate == null
          ? Texts.PerformanceBenchmarkNotCovered
          : format(Texts.PerformanceBenchmarkStale, dateOf(input.benchmarkLastPriceDate));
      case "OK":
        return Texts.PerformanceBenchmarkNotCovered;
    }
  }

  /**
   * The value bridge as a waterfall (spec "Performance charts"): every part is a step that starts where the previous one
   * ended, the opening, the performance-driven change and the closing value are marks, and net deposits are a step of
   * their own, set apart from the performance-driven parts.
   */
  #bridge(result: PeriodResult): Table {
    const b = result.performance.breakdown;
    const two = (value: Dec): Dec => new Dec(value.toDecimalPlaces(2, Dec.ROUND_HALF_UP));
    const opening = two(b.openingValue);
    const parts = [b.unrealizedCapitalGains, b.realizedCapitalGains, b.income, b.fees, b.taxes, b.currencyGains];
    const names = [
      Texts.PerformanceBridgeUnrealized,
      Texts.PerformanceBridgeRealized,
      Texts.PerformanceBridgeIncome,
      Texts.PerformanceBridgeFees,
      Texts.PerformanceBridgeTaxes,
      Texts.PerformanceBridgeCurrency,
    ];
    const steps: string[] = [];
    const values: Dec[] = [];
    let sum = ZERO;
    parts.forEach((p, i) => {
      const part = two(p);
      steps.push(names[i]);
      values.push(part);
      sum = sum.plus(part);
    });
    // what PP does not itemise, so the shown parts always add up to the shown closing value
    const other = two(result.performanceChange.minus(sum));
    if (!other.isZero()) {
      steps.push(Texts.PerformanceBridgeOther);
      values.push(other);
    }
    const change = two(result.performanceChange);
    const deposits = two(b.netDeposits);
    const closing = two(b.closingValue);
    const valueChangeOf = valueChange(result);
    // a waterfall from zero (design D5): the parts, the performance-driven change, net deposits and the change in value;
    // opening and closing value are figures of the heading line, not bars
    const running: number[] = [0];
    let total = ZERO;
    for (const value of values) {
      total = total.plus(value);
      running.push(total.toNumber());
    }
    running.push(change.toNumber());
    running.push(valueChangeOf.toNumber());
    const domain = Domain.of(running);
    const rows: Row[] = [];
    total = ZERO;
    values.forEach((value, i) => {
      rows.push(
        barRow(
          "",
          steps[i],
          amount(value, true),
          cellBar(domain, total.toNumber(), total.plus(value).toNumber(), Charts.colourOf(signum(value))),
        ),
      );
      total = total.plus(value);
    });
    rows.push(
      barRow(
        "sub",
        Texts.PerformanceChange,
        amount(change, true),
        cellBar(domain, 0, change.toNumber(), Charts.colourOf(signum(change))),
      ),
    );
    rows.push(
      barRow(
        "split",
        Texts.PerformanceBridgeDeposits,
        amount(deposits, true),
        cellBar(domain, change.toNumber(), valueChangeOf.toNumber(), Charts.TOTAL),
      ),
    );
    rows.push(
      barRow(
        "total",
        Texts.PerformanceBridgeValueChange,
        amount(valueChangeOf, true),
        cellBar(domain, 0, valueChangeOf.toNumber(), Charts.colourOf(signum(valueChangeOf))),
      ),
    );
    const heading = format(
      Texts.PerformanceBridgeFromTo,
      this.#input.reportingCurrency,
      amount(opening, false),
      dateOf(result.performance.openingDate),
      amount(closing, false),
      dateOf(result.performance.closingDate),
    );
    return table(
      "bridge",
      Texts.PerformanceBridgeTitle,
      Texts.PerformanceBridgeHint,
      heading,
      "",
      [col(Texts.PerformanceBridgeItem, "NAME", false), col(Texts.PerformanceBridgeAmount, "BAR_AMOUNT", false)],
      rows,
      [],
      -1,
      "",
      false,
    );
  }

  /** The day each instrument sold in any period was closed, by instrument, for the Review rows. */
  soldDates(): Map<string, string> {
    // parity: a HashMap in Java; the section only reads it by instrument
    const out = new Map<string, string>();
    for (const result of this.#input.results) {
      for (const i of result.instruments) {
        if (!sold(i)) continue;
        const day = soldOn(i);
        if (day == null) continue;
        const known = out.get(i.performance.uuid);
        out.set(
          i.performance.uuid,
          known == null || !(known > day) ? (known != null && known > day ? known : day) : known,
        );
      }
    }
    return out;
  }

  #instruments(result: PeriodResult, benchmark: PeriodBenchmark | null): Table {
    const input = this.#input;
    const withBenchmark = benchmark != null;
    const byUuid = benchmark == null ? new Map<string, InstrumentBenchmark>() : byUuidOf(benchmark);
    // the figures a reader scans; the others are in the opened row (design D6) next to its difference to the benchmark
    // the return stays plain (guide "Meaning markers")
    const cols: Col[] = [
      col(Texts.PerformanceColInstrument, "NAME", true),
      withBenchmark
        ? col(Texts.PerformanceColReturn, "PERCENT", true)
        : signedCol(Texts.PerformanceColReturn, "PERCENT", true),
    ];
    if (withBenchmark) cols.push(signedCol(Texts.PerformanceColVsBenchmark, "POINTS", true));
    const contributionCol = cols.length;
    cols.push(
      signedCol(Texts.PerformanceColContribution, "BAR_AMOUNT", true),
      col(Texts.PerformanceColVolatility, "PERCENT", true),
      col(Texts.PerformanceColDrawdown, "PERCENT", true),
    );
    const sorted = [...result.instruments].sort((a, b) => b.contribution.cmp(a.contribution));
    const held: Row[] = [];
    const soldRows: Row[] = [];
    for (const i of sorted) {
      const perf = i.performance;
      const isSold = sold(i);
      const marks: string[] = [];
      if (isSold) {
        const day = soldOn(i);
        marks.push(day == null ? Texts.PerformanceMarkSold : format(Texts.PerformanceMarkSoldOn, dateOf(day)));
      }
      if (i.shortHolding) marks.push(Texts.PerformanceMarkShort);
      if (i.incomplete) marks.push(Texts.PerformanceMarkIncomplete);
      const ib = byUuid.get(i.performance.uuid) ?? null;
      const cells: Cell[] = [];
      cells.push(cell(perf.name, perf.name, marks, chipsOf(signalsOfInstrument(this.#signals, i.performance.uuid))));
      cells.push(pct(perf.timeWeighted?.ttwror ?? null));
      if (withBenchmark) cells.push(pts(ib?.excessReturn ?? null));
      cells.push(money(i.contribution));
      cells.push(pctPlain(perf.risk?.volatility ?? null));
      cells.push(pct(perf.risk?.maxDrawdown == null ? null : new Dec(perf.risk.maxDrawdown.abs().neg())));
      // the opened row: one figure per line
      const lines: string[] = [];
      lines.push(Texts.PerformanceColCurrency + ": " + moneyOf(i.currencyPart).text);
      lines.push(Texts.PerformanceColDividends + ": " + moneyOf(perf.income?.dividends ?? null).text);
      lines.push(
        Texts.PerformanceColCosts + ": " +
          moneyOf(perf.expenses == null ? null : new Dec(costs(perf.expenses).neg())).text,
      );
      if (withBenchmark) {
        lines.push(Texts.PerformanceDetailBenchmark + ": " + pct(ib?.benchmarkReturn ?? null).text);
        const excess = ib?.moneyExcess ?? null;
        lines.push(
          Texts.PerformanceColMoneyExcess + ": " + moneyOf(excess).text +
            (excess != null && ib!.partial ? " (" + Texts.PerformanceMarkPartial + ")" : ""),
        );
      }
      (isSold ? soldRows : held).push(row("", cells, lines.join("\n")));
    }
    const fixed: Row[] = [];
    fixed.push(
      row("", fixedCells(Texts.PerformanceCashAndOther, null, null, result.cashAndOther, withBenchmark)),
    );
    fixed.push(
      row(
        "total",
        fixedCells(
          Texts.PerformanceTotal,
          result.performance.ttwror,
          benchmark?.excess ?? null,
          result.performanceChange,
          withBenchmark,
        ),
      ),
    );
    // the contribution has a bar on both sides of one zero line, on one scale for held and sold rows
    const barred = withBars([...held, ...soldRows], contributionCol, null);
    return table(
      "instruments",
      Texts.PerformanceInstrumentsTitle,
      Texts.PerformanceInstrumentsHint,
      unitOf(input.reportingCurrency),
      "",
      cols,
      barred.slice(0, held.length),
      fixed,
      contributionCol,
      "desc",
      true,
      barred.slice(held.length),
    );
  }

  #contributors(result: PeriodResult): Table {
    return this.#ranking(
      "contributors",
      Texts.PerformanceContributorsTitle,
      Texts.PerformanceContributorsHint,
      Texts.PerformanceContributorsNone,
      Texts.PerformanceColContribution,
      ranked(result),
      (i) => i.contribution,
    );
  }

  #excessRanking(result: PeriodResult, benchmark: PeriodBenchmark): Table {
    const byUuid = byUuidOf(benchmark);
    return this.#ranking(
      "excess",
      Texts.PerformanceExcessTitle,
      Texts.PerformanceExcessHint,
      Texts.PerformanceExcessNone,
      Texts.PerformanceColMoneyExcess,
      ranked(result),
      (i) => byUuid.get(i.performance.uuid)?.moneyExcess ?? null,
    );
  }

  /**
   * The five largest positive and the five largest negative values as one list, largest first, with bars on both sides
   * of one zero line and one scale (spec "Overview charts").
   */
  #ranking(
    id: string,
    title: string,
    hintText: string,
    empty: string,
    column: string,
    items: readonly InstrumentResult[],
    value: (i: InstrumentResult) => Dec | null,
  ): Table {
    const valued = items.map((i) => ({ i, v: value(i) })).filter((x): x is { i: InstrumentResult; v: Dec } =>
      x.v != null
    );
    const positive = valued.filter((x) => x.v.gt(0)).sort((a, b) => b.v.cmp(a.v)).slice(0, RANKED);
    const negative = valued.filter((x) => x.v.lt(0)).sort((a, b) => a.v.cmp(b.v)).slice(0, RANKED);
    const shown = [...positive, ...[...negative].reverse()];
    const rows = shown.map((x) => row("", [textCell(x.i.performance.name), cell(amount(x.v, true), plainString(x.v))]));
    return table(
      id,
      title,
      hintText,
      unitOf(this.#input.reportingCurrency),
      empty,
      [col(Texts.PerformanceColInstrument, "NAME", false), signedCol(column, "BAR_AMOUNT", false)],
      withBars(rows, 1, null),
      [],
      -1,
      "",
      false,
    );
  }

  #kinds(result: PeriodResult, benchmark: PeriodBenchmark | null): Table {
    const withBenchmark = benchmark != null;
    const cols: Col[] = [
      col(Texts.PerformanceColKind, "NAME", false),
      col(Texts.PerformanceColCount, "COUNT", false),
      signedCol(Texts.PerformanceColContribution, "BAR_AMOUNT", false),
      col(Texts.PerformanceColCurrency, "AMOUNT", false),
    ];
    if (withBenchmark) cols.push(signedCol(Texts.PerformanceColMoneyExcess, "AMOUNT_MARKED", false));
    const excesses = kindExcesses(result, benchmark);
    const rows: Row[] = [];
    let n = 0;
    for (const total of result.kinds) {
      if (total.instruments === 0) continue;
      const cells: Cell[] = [];
      cells.push(textCell(kindLabel(total.kind)));
      cells.push(textCell(String(total.instruments)));
      cells.push(cell(amount(total.contribution, true), plainString(total.contribution)));
      cells.push(textCell(amount(total.currencyPart, true)));
      if (withBenchmark) {
        const excess = excesses[n];
        cells.push(cell(amount(excess.moneyExcess, true), null, excess.complete ? [] : [Texts.PerformanceMarkPartial]));
      }
      n++;
      rows.push(row("", cells));
    }
    const fixed: Row[] = [];
    fixed.push(row("", kindTail(Texts.PerformanceCashAndOther, result.cashAndOther, cols.length)));
    fixed.push(row("total", kindTail(Texts.PerformanceTotal, result.performanceChange, cols.length)));
    return table(
      "kinds",
      Texts.PerformanceKindsTitle,
      Texts.PerformanceKindsHint,
      unitOf(this.#input.reportingCurrency),
      "",
      cols,
      withBars(rows, 2, null),
      fixed,
      -1,
      "",
      false,
    );
  }

  #lotsTable(): Table {
    const input = this.#input;
    const cols = [
      col(Texts.PerformanceColInstrument, "NAME", true),
      col(Texts.PerformanceColPurchased, "DATE", true),
      col(Texts.PerformanceColEntry, "AMOUNT", true),
      col(Texts.PerformanceColCurrentValue, "AMOUNT", true),
      col(Texts.PerformanceColReturn, "PERCENT", true),
      col(Texts.PerformanceColBenchmarkSince, "PERCENT", true),
      signedCol(Texts.PerformanceColDifference, "AMOUNT", true),
    ];
    const sorted = [...input.openLots].sort((a, b) => {
      const missing = Number(a.moneyDifference == null) - Number(b.moneyDifference == null);
      return missing !== 0 ? missing : (a.moneyDifference ?? ZERO).cmp(b.moneyDifference ?? ZERO);
    });
    const rows: Row[] = [];
    for (const lot of sorted) {
      const cells: Cell[] = [];
      cells.push(
        cell(
          lot.instrumentName,
          lot.instrumentName,
          lot.shortHolding ? [Texts.PerformanceMarkShort] : [],
          chipsOf(signalsOfLot(this.#signals, lot.instrumentUuid, lot.start, lot.shares)),
        ),
      );
      cells.push(plain(dateOf(lot.start), lot.start));
      cells.push(plain(amount(lot.entryValue, false), plainString(lot.entryValue)));
      cells.push(plain(amount(lot.currentValue, false), plainString(lot.currentValue)));
      cells.push(cell(percent(lot.lotReturn, true), plainString(lot.lotReturn)));
      cells.push(
        lot.benchmarkReturn == null
          ? textCell(Texts.PerformanceNotAvailable)
          : cell(percent(lot.benchmarkReturn, true), plainString(lot.benchmarkReturn)),
      );
      cells.push(lot.moneyDifference == null ? textCell(Texts.PerformanceNotAvailable) : money(lot.moneyDifference));
      rows.push(row("", cells));
    }
    return table(
      "lots",
      Texts.PerformanceLotsTitle,
      Texts.PerformanceLotsHint,
      unitOf(input.reportingCurrency),
      Texts.PerformanceLotsNone,
      cols,
      rows,
      [],
      6,
      "asc",
      true,
    );
  }

  // ---- HTML

  /** The view: heading, the period toolbar, every period as a stacked variant, the open lots and the data status. */
  html(): string {
    const input = this.#input;
    const out: string[] = [];
    out.push(`<section id="${ID}" class="page-section"><h2>${e(Texts.PerformanceHeading)}</h2>\n`);
    switch (input.state) {
      case "NO_TRADES":
        out.push(`<p class="empty">${e(Texts.PerformanceNoTrades)}</p>\n`);
        break;
      case "FAILED":
        out.push(
          `<p class="status-warning" role="alert">${e(format(Texts.PerformanceFailed, input.failure ?? ""))}</p>\n`,
        );
        break;
      case "OK":
        this.#ok(out);
        break;
    }
    out.push("</section>\n");
    return out.join("");
  }

  #ok(out: string[]): void {
    if (this.#panels.length === 0) {
      out.push(`<p class="empty">${e(Texts.PerformanceNoPeriod)}</p>\n`);
      return;
    }
    // the period tabs are the toolbar of the view (design D9)
    const unavailable = this.periodTabs(out, "perf", "perf-panel");
    if (unavailable.length > 0) out.push(`<p class="view-notice">${e(unavailable.join(" "))}</p>\n`);
    // key figures and instrument table: every available period is rendered; the panel keeps the height of the tallest
    // variant (design D3, D4)
    out.push(
      `<div id="perf-panel" class="stack" role="tabpanel" aria-labelledby="perf-tab-${this.#defaultKind}">`,
    );
    // only the default period is markup; the script builds the others from perf-data (design D2)
    for (const panel of this.#panels) {
      const isDefault = panel.kind === this.#defaultKind;
      out.push(
        `<div class="variant${isDefault ? " current" : ""}" data-period="${panel.kind}"${
          isDefault ? ">" : ' data-lazy="perf">'
        }`,
      );
      if (isDefault) panelHtml(out, panel);
      out.push("</div>");
    }
    out.push("</div>\n");
    this.#subTabs(out);
    out.push(this.#periodData());
    this.#status(out);
  }

  /**
   * The period tabs as the toolbar of a view: `perf` in the Performance view, `ov` in the Overview (change more-periods,
   * design D4); both lists change one selection. Returns the reasons of the periods not available.
   */
  periodTabs(out: string[], prefix: string, controls: string): string[] {
    out.push(`<div class="toolbar needs-js"><div class="tabs" id="${prefix}-tabs" role="tablist" aria-label="Period">`);
    const unavailable: string[] = [];
    for (const period of this.#input.periods) {
      const available = this.#panels.some((p) => p.kind === period.kind);
      const selected = available && period.kind === this.#defaultKind;
      const reason = format(Texts.PerformancePeriodUnavailable, LABELS[period.kind]);
      out.push(
        `<button type="button" role="tab" id="${prefix}-tab-${period.kind}" data-period="${period.kind}" aria-controls="${controls}" aria-selected="${selected}" tabindex="${
          selected ? "0" : "-1"
        }"`,
      );
      if (!available) {
        out.push(` disabled title="${e(reason)}"`);
        unavailable.push(reason);
      }
      out.push(`>${e(LABELS[period.kind])}</button>`);
    }
    out.push("</div></div>\n");
    return unavailable;
  }

  /** The sub-tabs: value bridge, kinds and, with a benchmark, the open lots. One is shown, whatever the period. */
  #subTabs(out: string[]): void {
    const subs: [string, string][] = [[SUB_BRIDGE, Texts.PerformanceSubBridge], [SUB_KINDS, Texts.PerformanceSubKinds]];
    if (this.#lots != null) subs.push([SUB_LOTS, Texts.PerformanceSubLots]);
    out.push('<div class="tabs needs-js" id="perf-subtabs" role="tablist" aria-label="Detail">');
    subs.forEach(([id, label], i) => {
      out.push(
        `<button type="button" role="tab" id="perf-sub-${id}" data-sub="${id}" aria-controls="perf-subpanel" aria-selected="${
          i === 0
        }" tabindex="${i === 0 ? "0" : "-1"}">${e(label)}</button>`,
      );
    });
    out.push(
      `</div>\n<div id="perf-subpanel" class="stack" role="tabpanel" aria-labelledby="perf-sub-${SUB_BRIDGE}">`,
    );
    // without scripts the variants of the default period and the open lots follow each other
    for (const panel of this.#panels) this.#subVariant(out, SUB_BRIDGE, panel, panel.bridge);
    for (const panel of this.#panels) this.#subVariant(out, SUB_KINDS, panel, panel.kinds);
    if (this.#lots != null) {
      out.push(`<div class="variant current" data-sub="${SUB_LOTS}">`);
      tableHtml(out, this.#lots, "");
      out.push("</div>");
    }
    out.push("</div>\n");
  }

  #subVariant(out: string[], sub: string, panel: Panel, t: Table): void {
    const isDefault = panel.kind === this.#defaultKind;
    out.push(
      `<div class="variant${isDefault ? " current" : ""}" data-sub="${sub}" data-period="${panel.kind}"${
        isDefault ? ">" : ` data-lazy="${sub}">`
      }`,
    );
    if (isDefault) tableHtml(out, t, panel.kind + "-");
    out.push("</div>");
  }

  /**
   * The periods other than the default as data for the script (design D2): per period the finished head, the instrument
   * table as data, and the bridge and kinds tables as finished markup.
   */
  #periodData(): string {
    const data = new Map<string, Out>();
    for (const panel of this.#panels) {
      if (panel.kind === this.#defaultKind) continue;
      const kind = panel.kind;
      const d = new Map<string, Out>();
      const head: string[] = [];
      panelHead(head, panel);
      d.set("head", markTerms(head.join("")));
      d.set("table", tableData(panel.instruments, kind + "-"));
      const bridge: string[] = [];
      tableHtml(bridge, panel.bridge, kind + "-");
      d.set("bridge", markTerms(bridge.join("")));
      const kinds: string[] = [];
      tableHtml(kinds, panel.kinds, kind + "-");
      d.set("kinds", markTerms(kinds.join("")));
      data.set(kind, d);
    }
    return `<script type="application/json" id="perf-data">${scriptJson(compact(data))}</script>\n`;
  }

  #status(out: string[]): void {
    const input = this.#input;
    const parts: string[] = [];
    const closing = input.periods.map((p) => p.closing)[0] ?? null;
    const valuation = input.valuationDate ?? closing;
    if (valuation != null) parts.push(format(Texts.PerformanceStatusValuation, dateOf(valuation)));
    // the periods close before the valuation date on the newest price day of the yardsticks (change comparison-date)
    const upTo = comparedUpTo(input);
    if (upTo != null) parts.push(format(Texts.PerformanceStatusCompared, dateOf(upTo)));
    parts.push(Texts.PerformanceStatusCostBasis);
    if (input.benchmarkLastPriceDate != null) {
      parts.push(format(Texts.PerformanceStatusLastPrice, dateOf(input.benchmarkLastPriceDate)));
    }
    parts.push(format(Texts.PerformanceStatusWarnings, input.tradeWarnings));
    out.push(`<div class="status perf-status"><div class="status-line">${e(parts.join(" · "))}`);
    if (input.benchmarks.length > 0) out.push(hint(Texts.PerformanceBenchmarkCaveat));
    out.push("</div>");
    if (input.tradeWarnings > 0) {
      out.push(
        `<p class="status-warning">${e(format(Texts.PerformanceWarningRows, input.tradeWarnings))}</p>`,
      );
    }
    out.push("</div>\n");
  }

  /** The period the page opens with. */
  defaultPeriod(): PeriodKind {
    return this.#defaultKind;
  }

  input(): PerformanceInput {
    return this.#input;
  }

  /** The panels, one per available period. */
  panels(): Panel[] {
    return [...this.#panels];
  }
}

const barRow = (cls: string, label: string, amountText: string, bar: string): Row =>
  row(cls, [textCell(label), withBar(textCell(amountText), bar)]);

/** The "Cash and other" and total rows: name, return, excess, contribution, then empty cells. */
function fixedCells(
  name: string,
  ttwror: Dec | null,
  excess: Dec | null,
  contribution: Dec,
  withBenchmark: boolean,
): Cell[] {
  const cells: Cell[] = [];
  cells.push(textCell(name));
  cells.push(ttwror != null ? pct(ttwror) : noneCell());
  if (withBenchmark) cells.push(excess != null ? pts(excess) : noneCell());
  cells.push(money(contribution));
  cells.push(noneCell());
  cells.push(noneCell());
  return cells;
}

function kindTail(name: string, contribution: Dec, width: number): Cell[] {
  const cells: Cell[] = [textCell(name), noneCell(), textCell(amount(contribution, true))];
  while (cells.length < width) cells.push(noneCell());
  return cells;
}

export type { Drivers };
