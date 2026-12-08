// Port of io.portfoliolens.page.LevelWords: the words and the scale of the levels of a gap to the benchmark (change
// add-excess-levels), shared by the Overview lead card, the Performance excess figure and the Strategy verdict so the
// three cannot differ.
import { Dec } from "../core/decimal.ts";
import { type Level, type Reading, swings as readingSwings } from "../core/excess_level.ts";
import { MIN_MONTHS } from "../core/monthly_returns.ts";
import { escape } from "./html.ts";
import { formatFixed } from "./java_format.ts";
import { format } from "./message_format.ts";
import * as Texts from "./texts.ts";

/** Where the marker of the scale stops, in usual swings from the benchmark. */
const END = 3;
const LEFT = 20;
const RIGHT = 980;
const CENTRE = (LEFT + RIGHT) / 2;

/** The name of a level, the same in every view. */
export function name(level: Level): string {
  switch (level) {
    case "ABOUT_LEVEL":
      return Texts.LevelAbout;
    case "BEHIND_WITHIN":
      return Texts.LevelBehindWithin;
    case "AHEAD_WITHIN":
      return Texts.LevelAheadWithin;
    case "CLEARLY_BEHIND":
      return Texts.LevelClearlyBehind;
    case "CLEARLY_AHEAD":
      return Texts.LevelClearlyAhead;
  }
}

const signum = (value: Dec) => value.isZero() ? 0 : value.isPositive() ? 1 : -1;

/**
 * The verdict of a level; `by` stands for the size of the gap as the caller words it and is put in place of a marker,
 * so markup in it survives escaping. `basis` is empty or names the taxes.
 */
export function verdict(reading: Reading, by: string, basis: string): string {
  const sign = signum(reading.difference);
  let template: string;
  switch (reading.level) {
    case "ABOUT_LEVEL":
      template = sign > 0
        ? Texts.LevelVerdictAboutAhead
        : sign < 0
        ? Texts.LevelVerdictAboutBehind
        : Texts.LevelVerdictAboutEven;
      break;
    case "BEHIND_WITHIN":
      template = Texts.LevelVerdictBehindWithin;
      break;
    case "AHEAD_WITHIN":
      template = Texts.LevelVerdictAheadWithin;
      break;
    case "CLEARLY_BEHIND":
      template = Texts.LevelVerdictClearlyBehind;
      break;
    case "CLEARLY_AHEAD":
      template = Texts.LevelVerdictClearlyAhead;
      break;
  }
  // a function as the replacement, so that `$` in `by` is not a pattern
  return escape(format(template, "@@", basis)).replaceAll("@@", () => by);
}

/**
 * The size of a usual swing or a gap in percentage points, without a sign: `5.00 pp`. This is
 * `PerformanceSection.points(fraction.abs())` without its plus sign: the hundredths of the absolute value, rounded
 * half up, with the thousands grouped.
 */
export function plainPoints(fraction: Dec): string {
  const rounded = fraction.abs().mul(100).toDecimalPlaces(2, Dec.ROUND_HALF_UP);
  const [whole, hundredths] = rounded.toFixed(2).split(".");
  return `${whole.replace(/\B(?=(\d{3})+$)/g, ",")}.${hundredths} pp`;
}

/** The explanation of the usual swing, as plain text. */
export function explanation(reading: Reading): string {
  return format(Texts.LevelExplanation, plainPoints(reading.swing));
}

/** The line that stands where there is no level: the history is too short. */
export function shortHistory(): string {
  return format(Texts.LevelShortHistory, MIN_MONTHS);
}

/** The text alternative of the scale: the gap, the usual swing and the level. */
export function alternative(reading: Reading): string {
  const sign = signum(reading.difference);
  const gap = sign === 0
    ? Texts.LevelGapNone
    : format(sign > 0 ? Texts.LevelGapAhead : Texts.LevelGapBehind, plainPoints(reading.difference));
  return format(Texts.LevelScaleAlt, gap, plainPoints(reading.swing), name(reading.level));
}

const num = (value: number) => formatFixed(value, 1);

function band(cls: string, swings: number, unit: number): string {
  const from = CENTRE - swings * unit;
  return `<rect class="${cls}" x="${num(from)}" y="6" width="${num(2 * swings * unit)}" height="28"/>`;
}

/**
 * The scale under the verdict: a line centred on the benchmark, the range of one usual swing and of 1.96 usual swings
 * on both sides, and a marker at the gap. A gap beyond three usual swings sits at the end of the line. The drawing is
 * an SVG without script; the labels are HTML, so text keeps its size, and the figure carries the text alternative.
 */
export function scale(reading: Reading): string {
  const swings = Math.max(-END, Math.min(END, readingSwings(reading)));
  const unit = (RIGHT - CENTRE) / END;
  const x = CENTRE + swings * unit;
  let out = `<figure class="scale" role="img" aria-label="${escape(alternative(reading))}">` +
    `<svg viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">`;
  out += band("outer", 1.96, unit);
  out += band("inner", 1, unit);
  out += `<line class="axis" x1="${num(LEFT)}" x2="${num(RIGHT)}" y1="20" y2="20" vector-effect="non-scaling-stroke"/>`;
  out += `<line class="mid" x1="${num(CENTRE)}" x2="${
    num(CENTRE)
  }" y1="6" y2="34" vector-effect="non-scaling-stroke"/>`;
  out += `<line class="marker" x1="${num(x)}" x2="${num(x)}" y1="2" y2="38" vector-effect="non-scaling-stroke"/></svg>`;
  out += `<figcaption><span class="scale-labels"><span>${escape(Texts.LevelScaleLabelBehind)}</span><span>` +
    `${escape(Texts.LevelScaleLabelBenchmark)}</span><span>${escape(Texts.LevelScaleLabelAhead)}</span></span>` +
    `<span class="scale-key">${escape(Texts.LevelScaleKey)}</span></figcaption></figure>`;
  return out;
}
