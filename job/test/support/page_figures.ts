// Port of io.portfoliolens.testing.PageFigures: the figures a page shows, and whether the page data holds each of them
// (change add-page-data-contract).
//
// A figure is a number in a text of the page, including the period variants the page keeps as embedded HTML. A figure
// is found in the page data when the data holds a number that the page's rounding turns into it, as is or as a
// percentage, or a count of a list, or a sum of one field over a list.
import { assertEquals } from "@std/assert";
import { Dec, isDecimal, type Json, parseJson } from "../../src/core/decimal.ts";
import { removeElements } from "./html_text.ts";

const SCRIPT = /<script\b(?![^>]*application\/json)[^>]*>.*?<\/script[^>]*>|<style\b[^>]*>.*?<\/style[^>]*>/gis;
const VARIANTS = /<script type="application\/json" id="(ov-data|perf-data)"[^>]*>(.*?)<\/script>/gs;
const OTHER_JSON = /<script type="application\/json"[^>]*>.*?<\/script>/gs;
/** The guide's texts: concepts, "How to read" notes and the tour, which explain and hold no figures of the portfolio. */
const GUIDE =
  /<(details|aside|div)[^>]*class="[^"]*(howto|concept|guide)[^"]*".*?<\/\1>|<div id="concept-[^"]*">.*?<\/div>/gs;
const ENTITY = /&#(x?)([0-9a-fA-F]+);/g;
const TAG = /<[^>]+>/;
const NUMBER = /(\d[\d,]*(?:\.\d+)?)/;
const NUMBERS = /(\d[\d,]*(?:\.\d+)?)/g;
const DATE = /\d{4}-\d{2}-\d{2}/g;
const SORT_KEY = /^-?\d+\.\d{5,}$/;
const STYLE = /^--[a-z]+:.*$/;

/** `Character.isWhitespace` of a UTF-16 unit: what `String.strip` removes (not the no-break spaces). */
function isWhitespace(c: string): boolean {
  const code = c.charCodeAt(0);
  if (code === 0xa0 || code === 0x2007 || code === 0x202f) return false;
  return (code >= 9 && code <= 13) || (code >= 0x1c && code <= 0x20) || code === 0x1680 ||
    (code >= 0x2000 && code <= 0x200a) || code === 0x2028 || code === 0x2029 || code === 0x205f || code === 0x3000;
}

/** `String.strip`. */
function strip(text: string): string {
  let from = 0;
  let to = text.length;
  while (from < to && isWhitespace(text[from])) from++;
  while (to > from && isWhitespace(text[to - 1])) to--;
  return text.substring(from, to);
}

/** `Pattern.split`: the trailing empty strings are dropped. */
function split(pattern: RegExp, text: string): string[] {
  const parts = text.split(pattern);
  while (parts.length > 0 && parts[parts.length - 1] === "") parts.pop();
  return parts;
}

function strings(element: Json, out: string[]): void {
  if (typeof element === "string") out.push(element + "\n");
  else if (Array.isArray(element)) element.forEach((e) => strings(e, out));
  else if (element !== null && typeof element === "object" && !isDecimal(element)) {
    Object.values(element).forEach((e) => strings(e, out));
  }
}

function unescape(text: string): string {
  const named = text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"')
    .replaceAll("&nbsp;", " ").replaceAll("&middot;", "·").replaceAll("&ndash;", "–")
    .replaceAll("&minus;", "−");
  const numeric = named.replace(
    ENTITY,
    (_m, hex: string, digits: string) => String.fromCodePoint(parseInt(digits, hex === "" ? 10 : 16)),
  );
  return numeric.replaceAll("&amp;", "&");
}

/** The texts of the page that hold a figure, one line each, in page order. */
export function texts(html: string): string[] {
  let parts = "";
  let body = removeElements(html, SCRIPT);
  for (const variants of body.matchAll(VARIANTS)) {
    const out: string[] = [];
    strings(parseJson(variants[2].replaceAll("<\\/", "</")), out);
    parts += out.join("");
  }
  body = body.replace(OTHER_JSON, "");
  const all = (body + "\n" + parts).replace(GUIDE, "");
  const out: string[] = [];
  for (const node of split(new RegExp(TAG.source, "g"), all)) {
    for (const line of split(/\n/, unescape(node))) {
      const text = strip(line);
      if (text !== "" && NUMBER.test(text) && !STYLE.test(text) && !SORT_KEY.test(text)) out.push(text);
    }
  }
  return out;
}

/** The numbers of the data in ascending order, without equal values (a `TreeSet<BigDecimal>`). */
class NumberSet {
  readonly #all: Dec[] = [];
  #sorted: Dec[] | null = null;

  add(value: Dec): void {
    this.#all.push(value);
    this.#sorted = null;
  }

  /** The least number that is not below `low`, or null. */
  ceiling(low: Dec): Dec | null {
    const sorted = this.#sorted ??= [...this.#all].sort((a, b) => a.cmp(b));
    let from = 0;
    let to = sorted.length;
    while (from < to) {
      const middle = (from + to) >>> 1;
      if (sorted[middle].cmp(low) < 0) from = middle + 1;
      else to = middle;
    }
    return from < sorted.length ? sorted[from] : null;
  }
}

/** Whether a number rounds or truncates to a value of `scale` decimals. */
function holds(numbers: NumberSet, value: Dec, scale: number): boolean {
  const unit = new Dec(1).div(new Dec(10).pow(scale));
  const low = value.minus(unit.div(2));
  const high = value.plus(unit);
  const candidate = numbers.ceiling(low);
  return candidate !== null && candidate.cmp(high) <= 0;
}

function collect(element: Json, numbers: NumberSet, found: Set<string>): void {
  if (isDecimal(element)) numbers.add(new Dec(element.abs()));
  else if (typeof element === "string") {
    found.add(element);
    if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(element)) numbers.add(new Dec(element).abs());
  } else if (Array.isArray(element)) {
    numbers.add(new Dec(element.length));
    const sums = new Map<string, Dec>();
    for (const item of element) {
      if (item !== null && typeof item === "object" && !Array.isArray(item) && !isDecimal(item)) {
        for (const [key, value] of Object.entries(item)) {
          if (isDecimal(value)) sums.set(key, (sums.get(key) ?? new Dec(0)).plus(value));
        }
      }
      collect(item, numbers, found);
    }
    for (const sum of sums.values()) numbers.add(sum.abs());
  } else if (element !== null && typeof element === "object") {
    Object.values(element).forEach((e) => collect(e, numbers, found));
  }
}

/**
 * The texts of the page with a figure that the page data does not hold, with how often each occurs; names the page
 * data holds as text are not figures. The data is the text of the page data file.
 */
export function missing(html: string, data: string): Map<string, number> {
  const numbers = new NumberSet();
  const found = new Set<string>();
  collect(parseJson(data), numbers, found);
  const result = new Map<string, number>();
  for (const text of texts(html)) {
    if (found.has(text)) continue;
    const withoutDates = text.replace(DATE, " ");
    for (const match of withoutDates.matchAll(NUMBERS)) {
      let token = match[1].replaceAll(",", "");
      if (token.endsWith(".")) token = token.substring(0, token.length - 1);
      const value = new Dec(token);
      const scale = token.includes(".") ? token.length - token.indexOf(".") - 1 : 0;
      if (!holds(numbers, value, scale) && !holds(numbers, value.div(100), scale + 2)) {
        result.set(text, (result.get(text) ?? 0) + 1);
      }
    }
  }
  return new Map([...result].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

/** The figure texts as one block for a golden file; equal pages give equal blocks. */
export function snapshot(html: string): string {
  return texts(html).join("\n") + "\n";
}

/**
 * Figures of the classic page that the page data does not hold yet; the list may only shrink; the new page takes these
 * figures from the page data once they are added there.
 */
const KNOWN_GAPS: readonly RegExp[] = [
  // the share of company value by revenue data, revenue fallback and none: worded by the look-through presenter
  /^Revenue data: .*$/,
  // the treemap's tile for the smallest companies: its size depends on the chart's layout
  /^[\d,]+ compan(ies|…).*$/,
  // the worked example in the explanation of the concentration figure: wording, not a figure of the portfolio
  /^.*Example: 1 \/ \(.*$/,
  // fixed chart labels: how many companies a chart shows is a constant of the page, not a figure
  /^Top \d+( companies)?$/,
];

/** Every figure of the page is in the page data, except the known gaps. */
export function assertParity(page: string, data: string): void {
  const gaps = [...missing(page, data)].filter(([text]) => !KNOWN_GAPS.some((p) => p.test(text)));
  assertEquals(gaps, [], "figures of the page missing in the page data");
}
