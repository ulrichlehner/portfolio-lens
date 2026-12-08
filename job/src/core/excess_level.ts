// Port of io.portfoliolens.core.ExcessLevel: how large a gap between the portfolio and the benchmark is compared with
// what chance alone produces (change add-excess-levels). The usual swing of a period is the tracking error times the
// square root of the period's length in years; the level of a gap is its size in usual swings. All figures are
// fractions, so 0.02 is 2.00 percentage points.
import { daysBetween } from "./dates.ts";
import { Dec } from "./decimal.ts";

/** The size in usual swings up to which a gap is within the usual swings: the 95% level of the Strategy view. */
export const WITHIN = new Dec("1.96");
const SCALE = 8;
const DAYS_PER_YEAR = 365.25;

/** The level of a gap; the direction is part of every level but about level. */
export type Level = "ABOUT_LEVEL" | "BEHIND_WITHIN" | "AHEAD_WITHIN" | "CLEARLY_BEHIND" | "CLEARLY_AHEAD";

/** Whether the gap is larger than the usual swings, the only level the lead card colours. */
export const isClear = (level: Level) => level === "CLEARLY_BEHIND" || level === "CLEARLY_AHEAD";

/** The direction of the gap: 1 ahead, -1 behind, 0 about level. */
export function direction(level: Level): number {
  if (level === "ABOUT_LEVEL") return 0;
  return level === "AHEAD_WITHIN" || level === "CLEARLY_AHEAD" ? 1 : -1;
}

/** A gap (portfolio less benchmark, before taxes) with the usual swing of its period and its level. */
export interface Reading {
  readonly difference: Dec;
  readonly swing: Dec;
  readonly level: Level;
}

/** The size of the gap in usual swings. */
export const swings = (reading: Reading) => reading.difference.toNumber() / reading.swing.toNumber();

/** The years between two days, as the page counts them everywhere. */
export function years(from: string, to: string): number {
  return Math.max(daysBetween(from, to) / DAYS_PER_YEAR, 1.0 / DAYS_PER_YEAR);
}

/**
 * The usual swing of a period: the annual tracking error times the square root of the years. Null without a
 * tracking error and with a tracking error of zero, which gives no scale to measure a gap by.
 */
export function usualSwing(trackingError: number | null, years: number): Dec | null {
  if (trackingError == null || !(trackingError > 0 && years > 0)) return null;
  // BigDecimal.valueOf(double) reads the shortest decimal text of the double, as String(number) does
  return new Dec(String(trackingError * Math.sqrt(years))).toDecimalPlaces(SCALE, Dec.ROUND_HALF_UP);
}

/**
 * The level of a gap: about level up to one usual swing, within the usual swings up to 1.96, clear beyond; the
 * boundaries belong to the lower level.
 */
export function levelOf(difference: Dec, swing: Dec): Level {
  const size = difference.abs().toDecimalPlaces(SCALE, Dec.ROUND_HALF_UP);
  const one = swing.toDecimalPlaces(SCALE, Dec.ROUND_HALF_UP);
  const sign = difference.isZero() ? 0 : difference.isPositive() ? 1 : -1;
  if (sign === 0 || size.lte(one)) return "ABOUT_LEVEL";
  if (size.lte(one.mul(WITHIN))) return sign > 0 ? "AHEAD_WITHIN" : "BEHIND_WITHIN";
  return sign > 0 ? "CLEARLY_AHEAD" : "CLEARLY_BEHIND";
}

/** The gap with its level, null without a usual swing. */
export function read(difference: Dec, trackingError: number | null, years: number): Reading | null {
  const swing = usualSwing(trackingError, years);
  return swing == null ? null : { difference, swing, level: levelOf(difference, swing) };
}
