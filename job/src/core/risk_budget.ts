// Port of io.portfoliolens.core.RiskBudget: the risk budget of the Strategy view (change risk-budget). The largest
// drop, the tracking error and the largest single company, each for the portfolio and the benchmark, against the
// limits the user set. Fractions, 0.15 is 15%. Pure calculation, no I/O.
import type { CompositionInstrument } from "./composition_instrument.ts";
import { Dec } from "./decimal.ts";
import type { GrowthPoint, Risk } from "./monthly_returns.ts";

/** The user's limits as fractions; null when not set. There are no defaults (design D5). */
export interface Limits {
  readonly drawdown: Dec | null;
  readonly trackingError: Dec | null;
  readonly company: Dec | null;
}

export const NO_LIMITS: Limits = { drawdown: null, trackingError: null, company: null };

/** A company and its share. */
export interface Company {
  readonly name: string;
  readonly share: Dec;
}

/** One row of the budget; a value is null when it cannot be measured. */
export interface Measure {
  readonly portfolio: Dec | null;
  readonly benchmark: Dec | null;
  readonly limit: Dec | null;
}

const shown = (fraction: Dec) => fraction.toDecimalPlaces(4, Dec.ROUND_HALF_UP);

/** The portfolio's value is above the limit, compared at two decimals of a percent as the page shows them. */
export function above(measure: Measure): boolean {
  return measure.portfolio != null && measure.limit != null && shown(measure.portfolio).gt(shown(measure.limit));
}

/**
 * `portfolioCompany` is the portfolio's largest company through the look-through, `benchmarkCompany` the largest
 * constituent of the benchmark fund, null without its composition.
 */
export interface Budget {
  readonly drawdown: Measure;
  readonly trackingError: Measure;
  readonly company: Measure;
  readonly portfolioCompany: Company | null;
  readonly benchmarkCompany: Company | null;
}

/** Java's BigDecimal.valueOf(double): the shortest text of the double. */
const ofDouble = (value: number) => new Dec(String(value));

/**
 * `growth` holds the growth points since the first trade, the portfolio before taxes and the benchmark on the same
 * dates; `risk` the risk-adjusted comparison, null below 36 monthly returns.
 */
export function riskBudget(
  growth: readonly GrowthPoint[],
  risk: Risk | null,
  portfolioCompany: Company | null,
  benchmarkCompany: Company | null,
  limits: Limits,
): Budget {
  return {
    drawdown: {
      portfolio: drop(growth.map((g) => g.portfolio)),
      benchmark: drop(growth.map((g) => g.benchmark)),
      limit: limits.drawdown,
    },
    // the benchmark is the reference of the tracking error, so its own is zero by definition (design D2)
    trackingError: {
      portfolio: risk == null ? null : ofDouble(risk.trackingError),
      benchmark: risk == null ? null : new Dec(0),
      limit: limits.trackingError,
    },
    company: {
      portfolio: portfolioCompany?.share ?? null,
      benchmark: benchmarkCompany?.share ?? null,
      limit: limits.company,
    },
    portfolioCompany,
    benchmarkCompany,
  };
}

/**
 * The largest fall from a previous high along the values, as a positive fraction (design D1); zero when the values
 * never fall, null with fewer than two values.
 */
export function drop(values: readonly number[]): Dec | null {
  if (values.length < 2) return null;
  let peak = values[0];
  let worst = 0;
  for (const v of values) {
    peak = Math.max(peak, v);
    if (peak > 0) worst = Math.max(worst, 1 - v / peak);
  }
  return ofDouble(worst);
}

/** A constituent of a fund's composition: its instrument and its weight as the provider wrote it. */
export interface Constituent {
  readonly instrument: CompositionInstrument;
  readonly weight: string | null;
}

/**
 * The largest constituent of a fund's composition by weight, named by its label; null without a constituent with a
 * positive weight. Malformed weights are skipped.
 */
export function largest(composition: { readonly constituents: readonly Constituent[] }): Company | null {
  let best: Company | null = null;
  for (const c of composition.constituents) {
    if (c.weight == null) continue;
    const w = parseWeight(c.weight.trim());
    if (w != null && w.gt(0) && (best == null || w.gt(best.share))) best = { name: c.instrument.label, share: w };
  }
  return best;
}

/** BigDecimal's grammar: an optional sign, digits with at most one point, an optional exponent. */
const BIG_DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

function parseWeight(text: string): Dec | null {
  return BIG_DECIMAL.test(text) ? new Dec(text) : null;
}
