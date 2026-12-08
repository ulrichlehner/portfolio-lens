// The text formats of io.portfoliolens.page.PerformanceSection that every section shares: amounts, percentages and
// percentage points with the sign of the page (the plus sign and the minus sign), the figure with its unit, and the
// colour of a sign (guide "Meaning markers"). Java holds them as static methods of the section; they live here so the
// Review section can use them without a cycle between the sections.
import { toPlainString } from "../core/big_scale.ts";
import { Dec } from "../core/decimal.ts";
import { escape as e } from "./html.ts";
import * as Texts from "./texts.ts";
import { heading } from "./views.ts";

export const MINUS = "−";
export const NONE = "–";

/** The percentage point unit with its full name. */
export const PP = `<abbr title="${Texts.PercentagePoints}">pp</abbr>`;

/** `new DecimalFormat("#,##0.00", ENGLISH).format(value)` of a decimal that has at most two decimals. */
export function groupedTwoDecimals(value: Dec): string {
  const [whole, hundredths] = value.toFixed(2).split(".");
  return `${whole.replace(/\B(?=(\d{3})+$)/g, ",")}.${hundredths}`;
}

function signedText(rounded: Dec, unit: string, signed: boolean): string {
  const text = groupedTwoDecimals(rounded.abs()) + unit;
  if (rounded.isZero()) return text;
  if (rounded.isNegative()) return MINUS + text;
  return signed ? "+" + text : text;
}

export function amount(value: Dec, signed: boolean): string {
  return signedText(new Dec(value.toDecimalPlaces(2, Dec.ROUND_HALF_UP)), "", signed);
}

export function percent(fraction: Dec, signed: boolean): string {
  return signedText(new Dec(fraction.mul(100).toDecimalPlaces(2, Dec.ROUND_HALF_UP)), "%", signed);
}

export function points(fraction: Dec): string {
  return signedText(new Dec(fraction.mul(100).toDecimalPlaces(2, Dec.ROUND_HALF_UP)), " pp", true);
}

/** `BigDecimal.toPlainString` of a decimal, with the scale it carries (big_scale.ts). */
export const plainString = (value: Dec): string => toPlainString(value);

/**
 * The class that gives a figure the colour of its sign (guide "Meaning markers"): " up" or " down", empty for zero.
 */
export const dir = (sign: number): string => sign > 0 ? " up" : sign < 0 ? " down" : "";

/** The sign of a decimal: -1, 0 or 1. */
export const signum = (value: Dec): number => value.isZero() ? 0 : value.isNegative() ? -1 : 1;

/**
 * A formatted figure in the colour of its sign, read from its first character: "+" up, a minus down, anything else
 * plain (guide "Meaning markers"). The script's `sig` does the same.
 */
export function signed(text: string): string {
  if (text.startsWith("+")) return `<span class="up">${e(text)}</span>`;
  if (text.startsWith("−") || text.startsWith("-")) return `<span class="down">${e(text)}</span>`;
  return e(text);
}

/** A figure as HTML; the unit "pp" carries its full name as a title. */
export function figure(value: string): string {
  return value.endsWith(" pp") ? e(value.substring(0, value.length - 3)) + " " + PP : e(value);
}

/** A figure in the colour of its sign, read from its first character; see `signed`. */
export function signedFigure(value: string): string {
  // an amount starts with its currency code: the sign follows it
  const number = /^[A-Z]{3} .*$/.test(value) ? value.substring(4) : value;
  const c = number === "" ? " " : number[0];
  const cls = c === "+" ? "up" : c === "−" || c === "-" ? "down" : "";
  return cls === "" ? figure(value) : `<span class="${cls}">${figure(value)}</span>`;
}

/** A row of costs, fees or taxes in a column of signed figures: its figures stay plain (guide "Meaning markers"). */
export const costRow = (cls: string): boolean => (" " + cls + " ").includes(" cost ");

/** A link to a view at the end of a heading line, named after the view. */
export function viewLink(view: string): string {
  return `<a class="to-view" href="#${view}" data-view="${view}">${e(heading(view))}</a>`;
}
