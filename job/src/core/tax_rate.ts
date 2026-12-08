// Port of io.portfoliolens.core.TaxRate: the tax rate of the comparison after taxes (change after-tax-comparison,
// design D2): set with LENS_TAX_RATE, or inferred from the portfolio's own bookings. One rate for gains and dividends,
// as a fraction. The inference takes, per instrument, the taxes over the realized gains and dividends they stand
// against, and the median of these ratios. When the median is within two percentage points of a known flat rate, that
// rate is used and named.
import { Dec } from "./decimal.ts";
import { DECIMAL64 } from "./monthly_returns.ts";
import type { PeriodResult } from "./performance_analysis.ts";

/** `rate` as a fraction (0.275 for 27.5 %); `set` when it comes from the setting; `name` of a matched flat rate. */
export interface TaxRate {
  readonly rate: Dec;
  readonly set: boolean;
  readonly name: string | null;
}

/** The highest inferred rate. */
export const MAX_INFERRED = new Dec("0.5");
/** How close the median must be to a known flat rate to take that rate. */
export const MATCH = new Dec("0.02");

/** Known flat rates on capital income, with their names. */
export const FLAT_RATES: readonly { rate: Dec; name: string }[] = [
  { rate: new Dec("0.275"), name: "Austrian capital gains tax" },
  { rate: new Dec("0.26375"), name: "German flat tax with solidarity surcharge" },
  { rate: new Dec("0.2799"), name: "German flat tax with solidarity surcharge and 9% church tax" },
];

/** The setting when present, else the rate inferred from the period that covers the whole history, else null. */
export function taxRateOf(setting: Dec | null, history: PeriodResult | null): TaxRate | null {
  if (setting != null) return { rate: setting, set: true, name: null };
  return history == null ? null : inferTaxRate(history);
}

/** The median ratio of taxes to realized gains and dividends over the instruments that have both. */
export function inferTaxRate(history: PeriodResult): TaxRate | null {
  const ratios: Dec[] = [];
  for (const item of history.instruments) {
    const perf = item.performance;
    const taxes = perf.expenses?.taxes ?? new Dec(0);
    const base = (perf.gains?.realizedCapitalGains ?? new Dec(0)).plus(perf.income?.dividends ?? new Dec(0));
    if (taxes.gt(0) && base.gt(0)) ratios.push(new Dec(new DECIMAL64(taxes).div(base)));
  }
  if (ratios.length === 0) return null;
  ratios.sort((a, b) => a.cmp(b));
  const n = ratios.length;
  const median = n % 2 === 1 ? ratios[n >> 1] : new Dec(new DECIMAL64(ratios[n / 2 - 1].plus(ratios[n / 2])).div(2));
  // the first of equally near rates wins, like Stream.min
  let nearest = FLAT_RATES[0];
  for (const flat of FLAT_RATES) {
    if (flat.rate.minus(median).abs().lt(nearest.rate.minus(median).abs())) nearest = flat;
  }
  if (nearest.rate.minus(median).abs().lte(MATCH)) return { rate: nearest.rate, set: false, name: nearest.name };
  return { rate: Dec.min(median, MAX_INFERRED), set: false, name: null };
}
