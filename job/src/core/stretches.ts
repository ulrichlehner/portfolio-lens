// Port of io.portfoliolens.core.Stretches: the stretches of a period for "When the gap opened" (change
// add-new-page-drove-view, design D2): calendar quarters for a period of a year or less, calendar years otherwise, the
// first and the last cut to the period. Like the periods, a stretch opens at the end of its opening day.
import { dateOf, isAfter, isBefore, lengthOfMonth, monthOf, plusYears, yearOf } from "./dates.ts";

export type StretchKind = "QUARTER" | "YEAR";

export interface Window {
  readonly kind: StretchKind;
  readonly opening: string;
  readonly closing: string;
}

/** The stretches from opening to closing, oldest first; empty when the period is empty. */
export function stretchesOf(opening: string, closing: string): Window[] {
  const out: Window[] = [];
  if (!isBefore(opening, closing)) return out;
  const kind: StretchKind = isAfter(closing, plusYears(opening, 1)) ? "YEAR" : "QUARTER";
  let at = opening;
  while (isBefore(at, closing)) {
    let end = kind === "YEAR" ? yearEnd(at) : quarterEnd(at);
    if (isAfter(end, closing)) end = closing;
    out.push({ kind, opening: at, closing: end });
    at = end;
  }
  return out;
}

/** The first 31 December after day. */
function yearEnd(day: string): string {
  const end = dateOf(yearOf(day), 12, 31);
  return isAfter(end, day) ? end : dateOf(yearOf(day) + 1, 12, 31);
}

/** The first quarter end after day. */
function quarterEnd(day: string): string {
  const year = yearOf(day);
  const month = (Math.floor((monthOf(day) - 1) / 3) + 1) * 3;
  const end = dateOf(year, month, lengthOfMonth(year, month));
  if (isAfter(end, day)) return end;
  const nextMonth = month + 3 > 12 ? month + 3 - 12 : month + 3;
  const nextYear = month + 3 > 12 ? year + 1 : year;
  return dateOf(nextYear, nextMonth, lengthOfMonth(nextYear, nextMonth));
}
