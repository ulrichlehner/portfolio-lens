// Port of io.portfoliolens.core.BenchmarkAccount: a benchmark account that mirrors cash flows (change trade-mirror,
// design D2, D3). Each flow buys or sells benchmark units at the price standing for its day, and the account is
// valued at the closing price. The balance may fall below zero when an outflow exceeds it. Pure calculation, no I/O.
import type { BenchmarkPrices } from "./benchmark_prices.ts";
import { daysBetween } from "./dates.ts";
import { Dec } from "./decimal.ts";
import { DECIMAL64 } from "./monthly_returns.ts";

/** One cash flow: `amount` positive when money goes in (a buy, an opening position), negative when it comes out. */
export interface Flow {
  readonly date: string;
  readonly amount: Dec;
}

/**
 * The account over one window. `closingValue` is the units held at the closing date times the closing price,
 * negative when the balance is; `outflows` is a positive amount; `averageCapital` is the modified Dietz denominator of
 * the flows, each weighted by the share of the window it stays in.
 */
export interface AccountResult {
  readonly closingValue: Dec;
  readonly inflows: Dec;
  readonly outflows: Dec;
  readonly averageCapital: Dec;
}

export const EMPTY_ACCOUNT: AccountResult = {
  closingValue: new Dec(0),
  inflows: new Dec(0),
  outflows: new Dec(0),
  averageCapital: new Dec(0),
};

/** What the account earned: its closing value plus what came out less what went in. */
export function earnings(result: AccountResult): Dec {
  return result.closingValue.plus(result.outflows).minus(result.inflows);
}

/** The sum of two accounts over the same window; the account is linear in its flows. */
export function plusAccount(a: AccountResult, b: AccountResult): AccountResult {
  return {
    closingValue: a.closingValue.plus(b.closingValue),
    inflows: a.inflows.plus(b.inflows),
    outflows: a.outflows.plus(b.outflows),
    averageCapital: a.averageCapital.plus(b.averageCapital),
  };
}

/**
 * Mirrors the flows from `opening` to `closing`. Flows of the same day are netted first. A flow dated on the opening
 * date stays in the window for its whole length. Null when a day with a flow or the closing date has no price.
 */
export function benchmarkAccount(
  opening: string,
  closing: string,
  flows: readonly Flow[],
  prices: BenchmarkPrices,
): AccountResult | null {
  const byDay = new Map<string, Dec>();
  for (const flow of flows) byDay.set(flow.date, (byDay.get(flow.date) ?? new Dec(0)).plus(flow.amount));
  const length = Math.max(daysBetween(opening, closing), 1);
  let units = new Dec(0);
  let inflows = new Dec(0);
  let outflows = new Dec(0);
  let capital = new Dec(0);
  for (const day of [...byDay.keys()].sort()) {
    const amount = byDay.get(day)!;
    if (amount.isZero()) continue;
    const price = prices.priceOn(day);
    if (price == null || price.lte(0)) return null;
    units = units.plus(new DECIMAL64(amount).div(price));
    if (amount.gt(0)) inflows = inflows.plus(amount);
    else outflows = outflows.minus(amount);
    const remaining = Math.max(daysBetween(day, closing), 0);
    capital = capital.plus(new DECIMAL64(amount.mul(remaining)).div(length));
  }
  const closingPrice = prices.priceOn(closing);
  if (closingPrice == null) return null;
  return { closingValue: new Dec(new DECIMAL64(units).mul(closingPrice)), inflows, outflows, averageCapital: capital };
}
