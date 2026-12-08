// Port of io.portfoliolens.page.Charts: the small charts of the page (design D1, D2). They add no element: a table bar
// is a background of the cell that holds the value, and a Review chart is a stack of background layers on one element.
// Positions are percentages of the element's width, so the charts follow the fixed column widths and need no script.
//
// Colours are the data colour tokens of `Style`: `--c-pos` (green) and `--c-neg` (red) for the sign of a value,
// `--c-bench` for the benchmark, the exposure colours for shares. A threshold is a dashed line in the text colour,
// because it is a rule rather than data.
import { formatFixed } from "./java_format.ts";

export const POS = "--c-pos";
export const NEG = "--c-neg";
export const BENCH = "--c-bench";
export const DIRECT = "--c-direct";
export const INDIRECT = "--c-indirect";
export const TOTAL = "--muted";
export const SHARE = "--c-share";
export const SHARE_2 = "--c-share-2";
export const COST = "--c-cost";
/** The portfolio as a comparison dot, set apart from the benchmark colour. */
export const PORTFOLIO = "--fg";

/** Height of one track of a Review chart, the gap between tracks, the top margin and the number of tracks. */
export const TRACK = 7;
export const GAP = 4;
export const TOP = 2;
export const TRACKS = 3;
export const HEIGHT = TOP * 2 + TRACKS * TRACK + (TRACKS - 1) * GAP;

/** The value range of a chart. */
export class Domain {
  constructor(readonly min: number, readonly max: number) {}

  /** The value range of a chart. It always contains zero, so bars start at a common zero line. */
  static of(values: Iterable<number>): Domain {
    let min = 0;
    let max = 0;
    for (const v of values) {
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    if (max - min <= 0) max = min + 1;
    return new Domain(min, max);
  }

  /** A range from the smallest to the largest value, without zero, with a margin at both ends. */
  static span(values: readonly number[]): Domain {
    let min = Number.MAX_VALUE;
    let max = -Number.MAX_VALUE;
    for (const v of values) {
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    if (values.length === 0) return new Domain(0, 1);
    const margin = Math.max((max - min) * 0.04, Math.abs(max) * 0.001 + 0.01);
    return new Domain(min - margin, max + margin);
  }

  /** The range widened at both ends by a share of its width, so marks at the ends are not cut. */
  padded(share: number): Domain {
    const margin = (this.max - this.min) * share;
    return new Domain(this.min - margin, this.max + margin);
  }

  holdsZero(): boolean {
    return this.min <= 0 && this.max >= 0;
  }

  /** The position of a value in percent of the width, clamped to the chart. */
  at(value: number): number {
    return Math.max(0, Math.min(100, (value - this.min) / (this.max - this.min) * 100));
  }

  zero(): number {
    return this.at(0);
  }
}

/** A percentage with one decimal and no zero decimal: `25%`, `29.7%`. */
export function pct(value: number): string {
  const text = formatFixed(value, 1);
  return (text.endsWith(".0") ? text.substring(0, text.length - 2) : text) + "%";
}

export function colourOf(value: number): string {
  return value < 0 ? NEG : POS;
}

/** The zero line; without it the style draws none. */
function zeroProperty(domain: Domain): string {
  return domain.holdsZero() ? `--z:${pct(domain.zero())};` : "";
}

/**
 * The custom properties of a table cell with a bar from `from` to `to`: zero line `--z`, bar start `--a`, bar end `--b`
 * and colour `--bc`. A bar is at least half a percent wide, so a small value stays visible. Without `to` and `colour`
 * the bar runs from zero to the value, coloured by its sign.
 */
export function cellBar(domain: Domain, value: number): string;
export function cellBar(domain: Domain, from: number, to: number, colour: string): string;
export function cellBar(domain: Domain, from: number, to?: number, colour?: string): string {
  if (to === undefined) return cellBar(domain, 0, from, colourOf(from));
  const a = domain.at(Math.min(from, to));
  const b = Math.max(domain.at(Math.max(from, to)), a + 0.5);
  return `${zeroProperty(domain)}--a:${pct(a)};--b:${pct(Math.min(b, 100))};--bc:var(${colour})`;
}

/** A total in a waterfall: a mark at the value instead of a bar, because its length from zero is not a step. */
export function cellMark(domain: Domain, value: number): string {
  const at = domain.at(value);
  const a = Math.max(0, Math.min(at, 100) - 0.6);
  return `${zeroProperty(domain)}--a:${pct(a)};--b:${pct(Math.min(a + 1.2, 100))};--bc:var(${TOTAL})`;
}

const top = (track: number) => TOP + track * (TRACK + GAP);

/** The background layers of one Review chart: bars and dots on tracks, threshold and zero lines. */
export class Layers {
  readonly #domain: Domain;
  readonly #images: string[] = [];
  readonly #sizes: string[] = [];
  readonly #positions: string[] = [];
  readonly #repeats: string[] = [];

  constructor(domain: Domain) {
    this.#domain = domain;
  }

  #add(image: string, size: string, position: string, repeat: string): void {
    this.#images.push(image);
    this.#sizes.push(size);
    this.#positions.push(position);
    this.#repeats.push(repeat);
  }

  /** A bar on a track from one value to another; with one value, from zero to it, coloured by its sign. */
  bar(track: number, value: number): Layers;
  bar(track: number, from: number, to: number, colour: string): Layers;
  bar(track: number, from: number, to?: number, colour?: string): Layers {
    if (to === undefined) return this.bar(track, 0, from, colourOf(from));
    const a = this.#domain.at(Math.min(from, to));
    const b = Math.min(100, Math.max(this.#domain.at(Math.max(from, to)), a + 0.5));
    this.#add(
      `linear-gradient(to right,transparent ${pct(a)},var(${colour}) ${pct(a)} ${pct(b)},transparent ${pct(b)})`,
      `100% ${TRACK}px`,
      `0 ${top(track)}px`,
      "no-repeat",
    );
    return this;
  }

  /** A dot on a track, for a benchmark or a comparison value. */
  dot(track: number, at: number, colour: string): Layers {
    // parity: TRACK / 2.0 is a double, so y always ends in .5 and prints like Double.toString
    const y = top(track) + TRACK / 2;
    this.#add(
      `radial-gradient(circle at ${
        pct(this.#domain.at(at))
      } ${y}px,var(${colour}) 3.5px,var(--bg) 4px,var(--bg) 5px,transparent 5.5px)`,
      "100% 100%",
      "0 0",
      "no-repeat",
    );
    return this;
  }

  /** A dashed vertical line at the threshold. */
  threshold(at: number): Layers {
    this.#add("linear-gradient(var(--fg) 50%,transparent 50%)", "1px 4px", `${pct(this.#domain.at(at))} 0`, "repeat-y");
    return this;
  }

  /** The zero line, when zero is inside the chart. */
  zero(): Layers {
    this.#add("linear-gradient(var(--muted),var(--muted))", "1px 100%", `${pct(this.#domain.zero())} 0`, "no-repeat");
    return this;
  }

  /** The inline style of the element; the first layer is drawn on top. */
  style(): string {
    const reversed = (list: readonly string[]) => [...list].reverse().join(",");
    return `background-image:${reversed(this.#images)};background-size:${reversed(this.#sizes)};` +
      `background-position:${reversed(this.#positions)};background-repeat:${reversed(this.#repeats)}`;
  }

  layers(): number {
    return this.#images.length;
  }
}
