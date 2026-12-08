// Port of io.portfoliolens.page.LookThroughOverlapModel: what the overlap matrix shows, without any drawing: the fund
// names, and per pair the text, the shade and the tooltip. The matrix has the same fund order on both axes; the chart
// draws every pair only once.
import { Dec } from "../core/decimal.ts";
import type { FundOverlap, Pair } from "../core/fund_overlap.ts";
import { sharedCount } from "../core/fund_overlap.ts";
import { DECIMAL64 } from "../core/monthly_returns.ts";
import { format } from "./message_format.ts";
import * as Texts from "./texts.ts";
import { Values } from "./values.ts";

/** Number of shared companies listed in a tooltip. */
export const TOOLTIP_COMPANIES = 5;

/**
 * One off-diagonal cell. The shade is the overlap relative to the largest overlap of the matrix, so small overlaps stay
 * distinguishable; the text always shows the absolute overlap and the detail the number of shared companies.
 */
export interface Cell {
  readonly text: string;
  readonly detail: string;
  readonly shade: number;
  readonly tooltip: string;
}

const percent = (fraction: Dec) => Values.Percent2.format(fraction.toNumber());

function cellOf(pair: Pair, maximum: Dec): Cell {
  const shade = maximum.gt(0) ? new Dec(new DECIMAL64(pair.overlap).div(maximum)).toNumber() : 0;
  const text = percent(pair.overlap);

  const lines: string[] = [];
  lines.push(`${pair.first.name} / ${pair.second.name}`);
  lines.push(`${Texts.LookThroughChartOverlap}: ${text}`);
  lines.push(format(Texts.LookThroughOverlapShared, sharedCount(pair)));
  if (pair.shared.length > 0) {
    lines.push(`${Texts.LookThroughOverlapLargestShared}:`);
    for (const shared of pair.shared.slice(0, TOOLTIP_COMPANIES)) {
      lines.push(`${shared.label}: ${percent(shared.overlap)}`);
    }
  }
  return {
    text,
    detail: format(Texts.LookThroughOverlapSharedCount, sharedCount(pair)),
    shade,
    tooltip: lines.join("\n"),
  };
}

export class LookThroughOverlapModel {
  readonly #names: readonly string[];
  readonly #excluded: readonly string[];
  readonly #cells: readonly (readonly (Cell | null)[])[];

  private constructor(
    names: readonly string[],
    excluded: readonly string[],
    cells: readonly (readonly (Cell | null)[])[],
  ) {
    this.#names = names;
    this.#excluded = excluded;
    this.#cells = cells;
  }

  static empty(): LookThroughOverlapModel {
    return new LookThroughOverlapModel([], [], []);
  }

  static of(overlap: FundOverlap): LookThroughOverlapModel {
    const funds = overlap.funds;
    const excluded = overlap.excluded.map((security) => security.name);
    if (funds.length < 2) return new LookThroughOverlapModel([], excluded, []);

    let maximum = new Dec(0);
    for (let ii = 0; ii < funds.length; ii++) {
      for (let jj = ii + 1; jj < funds.length; jj++) {
        const value = overlap.pair(ii, jj).overlap;
        if (value.gt(maximum)) maximum = value;
      }
    }

    const names = funds.map((fund) => fund.name);
    const cells = funds.map((_, ii) => funds.map((_, jj) => ii === jj ? null : cellOf(overlap.pair(ii, jj), maximum)));
    return new LookThroughOverlapModel(names, excluded, cells);
  }

  /** At least two decomposed funds are needed for a matrix. */
  isEmpty(): boolean {
    return this.#names.length < 2;
  }

  size(): number {
    return this.#names.length;
  }

  name(index: number): string {
    return this.#names[index];
  }

  /** The cell of two different funds; the diagonal has none. */
  cell(row: number, column: number): Cell | null {
    return this.#cells[row][column];
  }

  /** The funds that are held but not decomposed, as a text; null if there are none. */
  excludedText(): string | null {
    if (this.#excluded.length === 0) return null;
    return format(Texts.LookThroughOverlapExcluded, this.#excluded.join(", "));
  }
}
