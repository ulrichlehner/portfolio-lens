// Port of io.portfoliolens.page.StrategySection: the Strategy view (change strategy-check): the verdict since the first
// trade after taxes, the cost of activity, the evidence against luck, the hurdle, and three tables of conditions per
// position. Every text is a measurement, a condition or an explanation; the view states once that it gives no
// recommendation.
import type { TaxStep } from "../core/benchmark_comparison.ts";
import { taxStepAfter, taxStepExtra } from "../core/benchmark_comparison.ts";
import { hasBets, type Row as BetRow, type Scoreboard } from "../core/bet_scoreboard.ts";
import { Dec } from "../core/decimal.ts";
import { alphaDistinguishable, distinguishable, yearExcess } from "../core/monthly_returns.ts";
import type { Budget, Measure } from "../core/risk_budget.ts";
import { above } from "../core/risk_budget.ts";
import {
  assumedReturn,
  type Chain,
  type Cost,
  HORIZONS,
  lotGain,
  type Range,
  type Sale,
  type StrategyResult,
  type Switch,
} from "../core/strategy_check.ts";
import { doubleText } from "../data/page_data_writer.ts";
import { escape as e } from "./html.ts";
import { formatFixed } from "./java_format.ts";
import { format } from "./message_format.ts";
import { compared } from "./overview_section.ts";
import { amount, percent, plainString, points } from "./performance_format.ts";
import {
  type Cell,
  cell,
  col,
  noneCell,
  type Row,
  row,
  signedCol,
  table,
  tableHtml,
  textCell,
} from "./performance_section.ts";
import * as Texts from "./texts.ts";
import { Values } from "./values.ts";
import { STRATEGY_ID } from "./views.ts";

export const ID = STRATEGY_ID;

const pct = (fraction: number): string => percent(new Dec(String(fraction)), true);

const money = (value: Dec, signed: boolean): Cell => cell(amount(value, signed), plainString(value));

const percentCell = (fraction: Dec): Cell => cell(percent(fraction, true), plainString(fraction));

const unsigned = (fraction: number): string => pct(fraction).replaceAll("+", "");

const decimal = (value: number): string => formatFixed(value, 2).replaceAll("-", "−");

const share = (fraction: number): Cell => cell(pct(fraction), doubleText(fraction));

/** `Math.round` of a number of years, as the text shows it. */
const roundYears = (n: number): string => String(Math.round(n));

/**
 * `result` the check, null without one; `verdict` the lead card of the period since the first trade, from the Overview, or
 * empty; `comparisonStart` the later opening of the comparison since the first trade (change comparison-start, D4);
 * `risk` the risk budget, only with benchmark prices (change risk-budget).
 */
export class StrategySection {
  readonly #result: StrategyResult | null;
  readonly #currency: string;
  readonly #verdict: string;
  readonly #comparisonStart: string | null;
  readonly #risk: Budget | null;

  constructor(
    result: StrategyResult | null,
    currency: string,
    verdict: string,
    comparisonStart: string | null = null,
    risk: Budget | null = null,
  ) {
    this.#result = result;
    this.#currency = currency;
    this.#verdict = verdict;
    this.#comparisonStart = comparisonStart;
    this.#risk = risk;
  }

  html(): string {
    const out: string[] = [];
    out.push(
      `<section id="${ID}" class="page-section"><h2>${e(Texts.StrategyHeading)}</h2>\n<p class="view-notice">${
        e(Texts.StrategyNotice)
      }</p>`,
    );
    const r = this.#result;
    if (r == null) {
      out.push(`<p class="empty">${e(Texts.StrategyNone)}</p></section>\n`);
      return out.join("");
    }
    if (this.#verdict !== "") out.push(`<h3 class="perf-period">${e(Texts.StrategyVerdictTitle)}</h3>`, this.#verdict);
    // the card that explains the lead figure by the core and the bets (change add-bet-scoreboard)
    if (r.bets != null) this.#bets(out, r.bets);
    this.#cost(out, r.cost);
    if (r.taxStep != null) this.#taxStep(out, r.taxStep);
    this.#evidence(out, r);
    if (this.#risk != null) this.#riskBudget(out, this.#risk);
    if (r.chain != null) this.#chain(out, r.chain);
    this.#replacements(out, r.switches, r.range);
    this.#sales(out, r.sales);
    this.#drags(out, r);
    out.push("</section>\n");
    return out.join("");
  }

  /**
   * The core and the bets against the benchmark (change add-bet-scoreboard): a lead sentence, one row for the core, one
   * per bet and a total, then what "core" and "bet" mean and what the card could not compare. Measurements only.
   */
  #bets(out: string[], b: Scoreboard): void {
    const rows = b.rows.map((r) => betRow(r));
    const fixed = [betRow(b.total)];
    const unit = format(
      Texts.StrategyBetsUnit,
      this.#currency,
      Values.Date.format(b.period.opening),
      Values.Date.format(b.period.closing),
    );
    const t = table(
      "bets",
      Texts.StrategyBetsTitle,
      Texts.StrategyBetsHint,
      unit,
      "",
      [
        col(Texts.StrategyBetsColRow, "NAME", false),
        col(Texts.StrategyBetsColShare, "PERCENT", false),
        col(Texts.StrategyBetsColFirst, "DATE", false),
        signedCol(Texts.StrategyBetsColExcess, "AMOUNT", false),
        signedCol(Texts.StrategyBetsColPerYear, "POINTS", false),
        col(Texts.StrategyBetsColMonths, "COUNT", false),
        col(Texts.StrategyBetsColVerdict, "AMOUNT_MARKED", false),
        col(Texts.StrategyBetsColNeeded, "PERCENT", false),
      ],
      rows,
      fixed,
      -1,
      "",
      false,
      [],
      this.#betLead(b),
    );
    tableHtml(out, t, "", "");
    const notes: string[] = [];
    notes.push(b.coreNamed ? Texts.StrategyBetsCoreNamed : Texts.StrategyBetsCoreExplained);
    notes.push(Texts.StrategyBetsBetExplained);
    if (b.benchmarkMissing) notes.push(Texts.StrategyBetsMissing);
    else if (b.uncompared.length === 1) notes.push(format(Texts.StrategyBetsUncomparedOne, b.uncompared[0]));
    else if (b.uncompared.length > 0) {
      notes.push(format(Texts.StrategyBetsUncomparedMany, b.uncompared.length, b.uncompared.join(", ")));
    }
    // the compared share and what was left out, as the lead card says it
    const text = compared(b.coverage, b.leftOut);
    if (text !== "") notes.push(text.substring(0, 1).toUpperCase() + text.substring(1) + ".");
    out.push('<div class="perf-block">');
    for (const note of notes) out.push(`<p>${e(note)}</p>`);
    out.push("</div>");
  }

  /** The share of the bets and what the bets and the core earned against the benchmark, before taxes. */
  #betLead(b: Scoreboard): string[] {
    if (!hasBets(b)) return [format(Texts.StrategyBetsNone, this.#against(b.coreExcess, false))];
    const betShare = percent(b.betShare, false).replace(/\.\d+%/g, "%");
    return [
      format(Texts.StrategyBetsLead, betShare, this.#against(b.betExcess, false), this.#against(b.coreExcess, true)),
    ];
  }

  /** "EUR 2,100.00 less than the same money in the benchmark", or the short form for the second clause. */
  #against(excess: Dec, shortForm: boolean): string {
    const text = this.#currency + " " + amount(new Dec(excess.abs()), false);
    if (excess.isZero()) return shortForm ? Texts.StrategyBetsCoreSame : Texts.StrategyBetsSame;
    if (shortForm) return format(excess.isNegative() ? Texts.StrategyBetsCoreLess : Texts.StrategyBetsCoreMore, text);
    return format(excess.isNegative() ? Texts.StrategyBetsLess : Texts.StrategyBetsMore, text);
  }

  #cost(out: string[], c: Cost): void {
    const rows = [
      row("", [textCell(Texts.StrategyCostFees), money(c.fees, false)]),
      row("", [textCell(Texts.StrategyCostTaxes), money(c.taxes, true)]),
      row("", [textCell(Texts.StrategyCostRunning), money(c.running, true)]),
    ];
    const fixed = [
      row("total", [
        textCell(format(Texts.StrategyCostTotal, percent(c.share, false))),
        money(c.total, false),
      ]),
    ];
    const unit = format(Texts.PerformanceAmountsIn, this.#currency) + " · " +
      format(Texts.StrategyCostBasis, formatFixed(c.years, 1));
    const t = table(
      "cost",
      Texts.StrategyCostTitle,
      Texts.StrategyCostHint,
      unit,
      "",
      [col(Texts.StrategyColItem, "NAME", false), col(Texts.StrategyColPerYear, "AMOUNT", false)],
      rows,
      fixed,
      -1,
      "",
      false,
    );
    tableHtml(out, t, "", "");
    // the taxes actually paid since the first trade partly belong to years before the comparison start, so the extra
    // taxes are estimated from it and the step before and after taxes is left out (change comparison-start, D4)
    if (this.#comparisonStart != null) {
      out.push(
        `<p class="view-notice">${e(format(Texts.StrategyTaxesFrom, Values.Date.format(this.#comparisonStart)))}</p>`,
      );
    }
    if (c.unknownTer.length > 0) {
      out.push(`<p class="view-notice">${e(format(Texts.StrategyUnknownTer, c.unknownTer.join(", ")))}</p>`);
    }
  }

  #evidence(out: string[], r: StrategyResult): void {
    const ev = r.evidence;
    const rows = ev.years.map((y) =>
      row("", [
        textCell(String(y.year)),
        percentCell(y.portfolio),
        percentCell(y.benchmark),
        cell(points(yearExcess(y)), null),
      ])
    );
    const t = table(
      "evidence",
      Texts.StrategyEvidenceTitle,
      Texts.StrategyEvidenceHint,
      "",
      Texts.StrategyEvidenceNone,
      [
        col(Texts.StrategyColYear, "NAME", false),
        col(Texts.StrategyColPortfolio, "PERCENT", false),
        col(Texts.StrategyColBenchmark, "PERCENT", false),
        signedCol(Texts.StrategyColExcess, "POINTS", false),
      ],
      rows,
      [],
      -1,
      "",
      false,
    );
    tableHtml(out, t, "", "");
    // the measures from the monthly returns, what they say about luck, and the split by market exposure (D5)
    const lines: string[] = [];
    if (ev.risk == null) lines.push(format(Texts.StrategyEvidenceShort, String(ev.months)));
    else {
      const k = ev.risk;
      lines.push(
        format(
          Texts.StrategyEvidenceMeasures,
          String(k.months),
          pct(k.meanExcess),
          unsigned(k.trackingError),
          k.informationRatio == null ? "–" : decimal(k.informationRatio),
          k.yearsNeeded == null ? "–" : k.yearsNeeded > 999 ? "more than 999" : "about " + roundYears(k.yearsNeeded),
        ),
      );
      const years = formatFixed(k.months / 12.0, 1);
      lines.push(format(distinguishable(k) ? Texts.StrategyDistinguishable : Texts.StrategyLuck, years));
      lines.push(format(Texts.StrategyHurdle, decimal(k.beta), pct(k.exposure), pct(k.alpha)));
      // the verdict on alpha against the residual risk, left out without residual risk (change alpha-luck-test)
      const n = k.alphaYearsNeeded;
      if (n != null) {
        lines.push(
          alphaDistinguishable(k) ? format(Texts.StrategyAlphaDistinguishable, unsigned(k.residualRisk)) : format(
            Texts.StrategyAlphaLuck,
            unsigned(k.residualRisk),
            n > 999 ? "more than 999" : "about " + roundYears(n),
          ),
        );
      }
    }
    out.push(`<div class="perf-block"><h3>${e(Texts.StrategyHurdleTitle)}</h3>`);
    for (const line of lines) out.push(`<p>${e(line)}</p>`);
    out.push("</div>");
  }

  /**
   * The risk budget (change risk-budget, design D6): each measure for the portfolio and the benchmark against the user's
   * limit, a value above its limit in the bad colour with a mark.
   */
  #riskBudget(out: string[], b: Budget): void {
    const company = b.portfolioCompany == null
      ? Texts.StrategyRiskCompany
      : format(Texts.StrategyRiskCompanyNamed, b.portfolioCompany.name);
    const rows = [
      riskRow(Texts.StrategyRiskDrawdown, b.drawdown, false),
      riskRow(Texts.StrategyRiskTracking, b.trackingError, false),
      riskRow(company, b.company, true),
    ];
    const t = table(
      "risk",
      Texts.StrategyRiskTitle,
      Texts.StrategyRiskHint,
      "",
      "",
      [
        col(Texts.StrategyColMeasure, "NAME", false),
        col(Texts.StrategyColPortfolio, "PERCENT", false),
        col(Texts.StrategyColBenchmark, "PERCENT", false),
        col(Texts.StrategyColLimit, "PERCENT", false),
      ],
      rows,
      [],
      -1,
      "",
      false,
    );
    tableHtml(out, t, "", "");
    const notes: string[] = [];
    if (b.trackingError.portfolio == null) notes.push(Texts.StrategyRiskTrackingShort);
    notes.push(
      b.benchmarkCompany == null
        ? Texts.StrategyRiskNoComposition
        : format(Texts.StrategyRiskBenchmarkCompany, b.benchmarkCompany.name),
    );
    out.push('<div class="perf-block">');
    for (const note of notes) out.push(`<p>${e(note)}</p>`);
    out.push("</div>");
  }

  /** The chain per year from the excess before costs to the excess after taxes (design D7). */
  #chain(out: string[], c: Chain): void {
    const rows = [
      row("", [textCell(Texts.StrategyChainBeforeCosts), share(c.beforeCosts)]),
      // costs and taxes stay plain in the signed column (guide "Meaning markers")
      row("cost", [textCell(Texts.StrategyChainFees), share(-c.fees)]),
      row("cost", [textCell(Texts.StrategyChainRunning), share(-c.running)]),
      row("total", [textCell(Texts.StrategyChainBeforeTax), share(c.beforeTax)]),
      row("cost", [textCell(Texts.StrategyChainTaxes), share(-c.taxes)]),
    ];
    const fixed = [row("total", [textCell(Texts.StrategyChainAfterTax), share(c.afterTax)])];
    const t = table(
      "chain",
      Texts.StrategyChainTitle,
      Texts.StrategyChainHint,
      "",
      "",
      [col(Texts.StrategyColStep, "NAME", false), signedCol(Texts.StrategyColPerYear, "PERCENT", false)],
      rows,
      fixed,
      -1,
      "",
      false,
    );
    tableHtml(out, t, "", "");
  }

  /** From the money excess before taxes to the one after taxes since the first trade (design D6). */
  #taxStep(out: string[], s: TaxStep): void {
    const rows = [
      row("", [textCell(Texts.StrategyTaxBefore), money(s.before, true)]),
      // the taxes stay plain in the signed column (guide "Meaning markers")
      row("cost", [textCell(Texts.StrategyTaxPaid), money(new Dec(s.paid.neg()), true)]),
      row("cost", [textCell(Texts.StrategyTaxSale), money(new Dec(s.sale.neg()), true)]),
      row("cost", [textCell(Texts.StrategyTaxBenchmark), money(s.benchmark, true)]),
      row("total cost", [textCell(Texts.StrategyTaxExtra), money(new Dec(taxStepExtra(s).neg()), true)]),
    ];
    const fixed = [row("total", [textCell(Texts.StrategyTaxAfter), money(taxStepAfter(s), true)])];
    const t = table(
      "taxes",
      Texts.StrategyTaxTitle,
      Texts.StrategyTaxHint,
      format(Texts.PerformanceAmountsIn, this.#currency),
      "",
      [col(Texts.StrategyColStep, "NAME", false), signedCol(Texts.StrategyColAmount, "AMOUNT", false)],
      rows,
      fixed,
      -1,
      "",
      false,
    );
    tableHtml(out, t, "", "");
  }

  #replacements(out: string[], list: readonly Switch[], range: Range | null): void {
    // the benchmark return the break-even assumes (change switch-break-even, D3, D5)
    const assumed = range == null
      ? Texts.StrategyReplaceNoReturn
      : format(Texts.StrategyReplaceReturn, pct(assumedReturn(range)));
    const rows: Row[] = [];
    for (const s of list) {
      const cells: Cell[] = [];
      cells.push(cell(s.name, s.name));
      cells.push(money(s.value, false));
      cells.push(money(s.taxNow, false));
      cells.push(s.costDifference == null ? textCell(Texts.PerformanceNotAvailable) : percentCell(s.costDifference));
      for (const h of HORIZONS) cells.push(percentCell(s.breakEven.get(h)!));
      rows.push(row("", cells));
    }
    const t = table(
      "replace",
      Texts.StrategyReplaceTitle,
      Texts.StrategyReplaceHint,
      format(Texts.PerformanceAmountsIn, this.#currency) + " · " + assumed,
      Texts.StrategyReplaceNone,
      [
        col(Texts.StrategyColFund, "NAME", false),
        col(Texts.StrategyColValue, "AMOUNT", false),
        col(Texts.StrategyColTaxNow, "AMOUNT", false),
        col(Texts.StrategyColTerDifference, "PERCENT", false),
        col(Texts.StrategyColBreakEven5, "PERCENT", false),
        col(Texts.StrategyColBreakEven10, "PERCENT", false),
      ],
      rows,
      [],
      -1,
      "",
      false,
    );
    tableHtml(out, t, "", "");
  }

  #sales(out: string[], list: readonly Sale[]): void {
    const rows: Row[] = [];
    for (const s of list) {
      const offsets = s.offsets.map(lotGain).reduce((a, b) => a.plus(b), new Dec(0));
      const detail: string[] = [];
      for (const lot of s.lots) {
        detail.push(format(Texts.StrategySaleLot, Values.Date.format(lot.start), amount(lotGain(lot), true)));
      }
      for (const lot of s.offsets) {
        detail.push(
          format(Texts.StrategySaleOffset, lot.name, Values.Date.format(lot.start), amount(lotGain(lot), true)),
        );
      }
      rows.push(
        row("", [
          cell(s.name, s.name),
          cell(String(s.lots.length), String(s.lots.length)),
          money(s.gain, true),
          money(s.tax, false),
          offsets.isZero() ? noneCell() : money(offsets, true),
        ], detail.join("\n")),
      );
    }
    const t = table(
      "sale",
      Texts.StrategySaleTitle,
      Texts.StrategySaleHint,
      format(Texts.PerformanceAmountsIn, this.#currency),
      Texts.StrategySaleNone,
      [
        col(Texts.StrategyColPosition, "NAME", false),
        col(Texts.StrategyColLots, "COUNT", false),
        signedCol(Texts.StrategyColGain, "AMOUNT", false),
        col(Texts.StrategyColTax, "AMOUNT", false),
        col(Texts.StrategyColOffsets, "AMOUNT", false),
      ],
      rows,
      [],
      -1,
      "",
      false,
    );
    tableHtml(out, t, "", "");
  }

  #drags(out: string[], r: StrategyResult): void {
    const rows: Row[] = [];
    for (const d of r.drags) {
      const cells: Cell[] = [];
      cells.push(cell(d.name, d.name));
      cells.push(money(d.yearly, false));
      for (const h of HORIZONS) {
        const v = d.byHorizon.get(h)!;
        cells.push(textCell(amount(v[0], false) + " – " + amount(v[2], false)));
      }
      rows.push(row("", cells));
    }
    const range = r.range;
    const unit = format(Texts.PerformanceAmountsIn, this.#currency) + (range == null ? "" : " · " +
      format(
        Texts.StrategyRange,
        pct(range.low),
        pct(range.middle),
        pct(range.high),
        range.historyYears,
        range.window,
      ));
    const t = table(
      "drag",
      Texts.StrategyDragTitle,
      Texts.StrategyDragHint,
      unit,
      Texts.StrategyDragNone,
      [
        col(Texts.StrategyColPosition, "NAME", false),
        col(Texts.StrategyColPerYear, "AMOUNT", false),
        col(Texts.StrategyCol5Years, "AMOUNT_MARKED", false),
        col(Texts.StrategyCol10Years, "AMOUNT_MARKED", false),
      ],
      rows,
      [],
      -1,
      "",
      false,
    );
    tableHtml(out, t, "", "");
  }
}

function betRow(r: BetRow): Row {
  const total = r.verdict == null;
  const label = total ? Texts.StrategyBetsRowTotal : r.core ? Texts.StrategyBetsRowCore : r.label;
  const marks = r.sold && !total ? [Texts.PerformanceMarkSold] : [];
  const cells: Cell[] = [];
  cells.push(cell(label, label, marks));
  cells.push(cell(percent(r.share, false), plainString(r.share)));
  cells.push(r.firstHeld == null ? noneCell() : textCell(Values.Date.format(r.firstHeld)));
  cells.push(money(r.moneyExcess, true));
  cells.push(r.perYear == null ? noneCell() : cell(points(r.perYear), null));
  const verdict = r.verdict;
  cells.push(verdict == null ? noneCell() : textCell(String(verdict.months)));
  cells.push(
    verdict == null ? noneCell() : textCell(
      verdict.kind === "TOO_SHORT"
        ? Texts.StrategyBetsShort
        : verdict.kind === "LUCK"
        ? Texts.StrategyBetsLuck
        : Texts.StrategyBetsDistinguishable,
    ),
  );
  const needed = verdict?.yearsNeeded ?? null;
  cells.push(
    needed == null
      ? noneCell()
      : textCell(needed > 999 ? Texts.StrategyBetsNeededMany : format(Texts.StrategyBetsNeeded, roundYears(needed))),
  );
  const lines: string[] = [];
  // the overlap is named for core funds only: it is what makes them core. For a bet the measure rests on the few
  // companies both sides identify alike, and a rounded 0% would read as a finding
  for (const m of r.members) {
    lines.push(
      m.overlap != null && r.core
        ? format(Texts.StrategyBetsDetailShared, m.name, percent(m.overlap, false).replace(/\.\d+%/g, "%"))
        : m.name,
    );
  }
  const open = !total && (r.core || r.members.length > 1);
  return row(total ? "total" : "", cells, open ? lines.join("\n") : null);
}

function riskRow(label: string, m: Measure, approximate: boolean): Row {
  const over = above(m);
  const marks = over ? [Texts.StrategyRiskAbove] : [];
  // the approximate label beside the name, where marks float and the name truncates before them
  const name = cell(label, null, approximate && m.portfolio != null ? [Texts.StrategyRiskApproximate] : []);
  const portfolio = m.portfolio == null
    ? cell("–")
    : cell(percent(m.portfolio, false), plainString(m.portfolio), marks);
  const benchmark = m.benchmark == null ? cell("–") : cell(percent(m.benchmark, false), plainString(m.benchmark));
  const limit = m.limit == null ? cell(Texts.StrategyRiskNotSet) : cell(percent(m.limit, false), plainString(m.limit));
  return row(over ? "over" : m.limit == null ? "nolimit" : "", [name, portfolio, benchmark, limit]);
}
