// "Try it": what selling part of a holding, or buying more of it, would change. Everything is computed here from the
// page data; nothing is sent or stored (change add-new-page-try-view).
import type { PageData } from './data';
import type { Owned } from './own';

export interface TryHolding {
  uuid: string;
  name: string;
  kind: string;
  value: number;
}

export type Side = 'sell' | 'buy';

export interface Trade {
  holding: TryHolding;
  side: Side;
  amount: number;
}

export interface Named {
  label: string;
  share: number;
}

export interface TaxEstimate {
  /** the realized gain of the lots the sale closes, FIFO */
  gain: number;
  /** the tax at the rate, never below zero; null without a rate */
  tax: number | null;
  rate: number | null;
  /** whether the rate was set in the configuration; false when Lens inferred it */
  set: boolean;
  /** losses in other holdings that could offset the gain */
  offsets: { names: string[]; loss: number };
}

export interface Switch {
  taxNow: number;
  costDifference: number | null;
  breakEven: number | null;
}

export interface Outcome {
  invested: { now: number; after: number };
  company: { now: Named; after: Named } | null;
  business: { now: Named; after: Named } | null;
  fees: { now: number; after: number; unknown: string[] } | null;
  /** for a sale: the estimate, or the reason there is none */
  tax: TaxEstimate | 'no-lots' | null;
}

export interface Lot {
  start: string;
  entry: number;
  current: number;
}

export interface Sale {
  uuid: string;
  lots: Lot[];
  offsets: { name: string; gain: number }[];
}

interface RawStrategy {
  sales?: Sale[];
  switches?: { uuid: string; taxNow: number; costDifference: number | null; breakEven: Record<string, number> }[];
  cost?: { ters?: { uuid: string; name: string; ter: number }[] } | null;
}

export const strategyOf = (data: PageData) => (data.strategy ?? null) as unknown as RawStrategy | null;

/** The holdings with a value at the valuation date, largest first. */
export function tryHoldings(data: PageData): TryHolding[] {
  const results = data.performance.results;
  const result = results.find((r) => r.period.kind === 'SINCE_FIRST_TRADE') ?? results[results.length - 1];
  return (result?.instruments ?? [])
    .map((i) => ({ uuid: i.performance.uuid, name: i.performance.name, kind: i.kind, value: i.performance.valuation?.closingValue ?? 0 }))
    .filter((h) => h.value > 0)
    .sort((a, b) => b.value - a.value);
}

/** Keyboard step of the amount: €1,000, or 5% of the holding when that is smaller. */
export function step(value: number): number {
  return value >= 20_000 ? 1000 : Math.max(1, Math.round(value * 0.05));
}

/** The largest amount: all of the holding for a sale, as much again for a purchase. */
export function maxAmount(h: TryHolding): number {
  return Math.round(h.value);
}

/** The factor everything held through the holding is scaled by. */
export function factor(t: Trade): number {
  const f = t.amount / t.holding.value;
  return t.side === 'sell' ? Math.max(0, 1 - f) : 1 + f;
}

const largest = (entries: Iterable<[string, number]>, total: number): Named | null => {
  let best: Named | null = null;
  for (const [label, value] of entries) if (!best || value / total > best.share) best = { label, share: value / total };
  return best;
};

/** What the trade would change. */
export function outcome(data: PageData, owned: Owned | null, t: Trade): Outcome {
  const f = factor(t);
  const delta = t.side === 'sell' ? -Math.min(t.amount, t.holding.value) : t.amount;
  const total = owned?.total ?? tryHoldings(data).reduce((a, h) => a + h.value, 0);
  const invested = { now: total, after: Math.max(0, total + delta) };

  let company: Outcome['company'] = null;
  let business: Outcome['business'] = null;
  if (owned && invested.after > 0) {
    const after = new Map<string, number>();
    for (const c of owned.companies) {
      let v = 0;
      for (const p of c.contributions) v += p.origin === t.holding.name ? p.value * f : p.value;
      after.set(c.key, v);
    }
    const label = new Map(owned.companies.map((c) => [c.key, c.label]));
    const now = largest(owned.companies.map((c) => [c.label, c.total]), invested.now);
    const then = largest([...after].map(([k, v]) => [label.get(k)!, v]), invested.after);
    if (now && then) company = { now, after: then };
    const sum = (list: { key: string }[], m: (k: string) => number) => list.reduce((a, c) => a + m(c.key), 0);
    const totals = new Map(owned.companies.map((c) => [c.key, c.total]));
    const bNow = largest(owned.sectors.map((g) => [g.label, sum(g.companies, (k) => totals.get(k) ?? 0)]), invested.now);
    const bThen = largest(owned.sectors.map((g) => [g.label, sum(g.companies, (k) => after.get(k) ?? 0)]), invested.after);
    if (bNow && bThen) business = { now: bNow, after: bThen };
  }

  const strategy = strategyOf(data);
  let fees: Outcome['fees'] = null;
  const ters = strategy?.cost?.ters;
  // no known running cost at all: unknown, not zero
  if (ters && ters.length > 0) {
    const holdings = tryHoldings(data);
    const value = new Map(holdings.map((h) => [h.uuid, h.value]));
    let now = 0;
    let after = 0;
    for (const x of ters) {
      const v = value.get(x.uuid) ?? 0;
      now += v * x.ter;
      after += (x.uuid === t.holding.uuid ? v * f : v) * x.ter;
    }
    const known = new Set(ters.map((x) => x.uuid));
    fees = { now, after, unknown: holdings.filter((h) => h.kind === 'FUND' && !known.has(h.uuid)).map((h) => h.name) };
  }

  let tax: Outcome['tax'] = null;
  if (t.side === 'sell') {
    const sale = strategy?.sales?.find((s) => s.uuid === t.holding.uuid);
    if (!sale || sale.lots.length === 0) tax = 'no-lots';
    else {
      const lotsValue = sale.lots.reduce((a, l) => a + l.current, 0);
      const gain = fifoGain(sale.lots, Math.min(t.amount, t.holding.value) * (lotsValue / t.holding.value));
      const rate = data.performance.taxRate;
      const names = [...new Set(sale.offsets.filter((o) => o.gain < 0).map((o) => o.name))];
      const loss = sale.offsets.reduce((a, o) => a + Math.min(0, o.gain), 0);
      tax = { gain, rate: rate?.rate ?? null, set: rate?.set ?? false, tax: rate ? Math.max(0, gain) * rate.rate : null, offsets: { names, loss: -loss } };
    }
  }
  return { invested, company, business, fees, tax };
}

/** The gain realized by selling an amount from the lots, oldest first, the last one in part. */
export function fifoGain(lots: Lot[], amount: number): number {
  let left = amount;
  let gain = 0;
  for (const l of [...lots].sort((a, b) => a.start.localeCompare(b.start))) {
    if (left <= 0 || l.current <= 0) continue;
    const take = Math.min(left, l.current);
    gain += (take / l.current) * (l.current - l.entry);
    left -= take;
  }
  return gain;
}

/** Switching the holding to the benchmark instead, when the page data has it. */
export function switchOf(data: PageData, uuid: string): Switch | null {
  const s = strategyOf(data)?.switches?.find((x) => x.uuid === uuid);
  if (!s) return null;
  return { taxNow: s.taxNow, costDifference: s.costDifference, breakEven: s.breakEven?.['10'] ?? null };
}

/** The trade in the address, or null. */
export function parseTrade(params: URLSearchParams, holdings: TryHolding[]): Trade | null {
  const holding = holdings.find((h) => h.uuid === params.get('h')) ?? holdings[0];
  if (!holding) return null;
  const side: Side = params.get('do') === 'buy' ? 'buy' : 'sell';
  const raw = Number(params.get('amount'));
  const amount = Number.isFinite(raw) && raw > 0 ? Math.min(raw, maxAmount(holding)) : Math.min(maxAmount(holding), Math.round(holding.value / 4 / step(holding.value)) * step(holding.value) || step(holding.value));
  return { holding, side, amount };
}
