// Exit rules for bets (change add-action-plan, design D3a, D3b, D3c): a stop or limit price to keep at the broker on
// every run, a sell step when a rule fires, what a rule would have done on the holding's own month-end prices
// (hindsight, said so), how often a stop that close was hit by normal swings, and the choices for a bet with no rule.
import type { PageData } from './data';
import type { Step } from './actions';
import type { ExitRules } from './plan';
import { fifoGain, strategyOf, type Lot } from './trade';

export interface PricePoint {
  date: string;
  price: number;
}

/** A held position as the page data carries it (since 1.5.0). */
export interface Position {
  uuid: string;
  name: string;
  isin: string | null;
  shares: number;
  value: number;
  price: number;
  quote: { value: number; currency: string; date: string | null } | null;
  history: PricePoint[];
  high: PricePoint | null;
}

export const positionsOf = (data: PageData): Position[] => ((data as unknown as { positions?: Position[] }).positions ?? []);

/** What Lens knows about a bet: its position, the price paid on average, when the first open lot started. */
export interface Bet {
  position: Position;
  /** the average price paid per share of the open lots; null without lots */
  paid: number | null;
  /** the start of the first open lot */
  since: string | null;
  /** the highest price since the first open lot, today's at least */
  high: PricePoint;
  /** the excess over the benchmark since the first trade, as a fraction; null when unknown */
  excess: number | null;
  lots: Lot[];
}

const day = (iso: string) => iso.slice(0, 10);

export function betOf(data: PageData, position: Position): Bet {
  const sale = strategyOf(data)?.sales?.find((s) => s.uuid === position.uuid);
  const lots = sale?.lots ?? [];
  const entry = lots.reduce((a, l) => a + l.entry, 0);
  const current = lots.reduce((a, l) => a + l.current, 0);
  const paid = lots.length && current > 0 ? (position.price * entry) / current : null;
  const since = lots.length ? lots.map((l) => day(l.start)).sort()[0] : null;
  let high: PricePoint = { date: position.history.at(-1)?.date ?? '', price: position.price };
  const consider = (p: PricePoint | null) => {
    if (p && (!since || p.date >= since) && p.price > high.price) high = p;
  };
  position.history.forEach(consider);
  consider(position.high);
  const benchmarks = data.performance.benchmarks?.find((b) => b.period.kind === 'SINCE_FIRST_TRADE');
  const excess = benchmarks?.instruments.find((i) => i.uuid === position.uuid)?.excessReturn ?? null;
  return { position, paid, since, high, excess, lots };
}

export type InstructionKind = 'stop' | 'limit' | 'date';

export interface Instruction {
  kind: InstructionKind;
  /** the rule in words */
  rule: string;
  /** the order or the date to keep */
  text: string;
  /** stop or limit price, in the reporting currency */
  price: number | null;
  /** shares for the order, rounded down; null for "all" */
  shares: number | null;
  /** the rule fires today */
  fired: boolean;
}

export interface ExitStatus {
  bet: Bet;
  instructions: Instruction[];
  /** the sell step when a rule fires */
  step: Step | null;
  /** the stop to keep at the broker: the higher of trailing stop and stop loss */
  stop: number | null;
}

const money = (v: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
const portion = (v: number) => (v === 0.5 ? 'half' : v === 1 ? 'all' : pct(v));
const addMonths = (iso: string, months: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
};

/** The instructions of a bet's exit rules today (design D3a). */
export function exitStatus(bet: Bet, rules: ExitRules, today: string, currency: string): ExitStatus {
  const p = bet.position;
  const out: Instruction[] = [];
  let sellAll: string | null = null;
  let sellPart: { part: number; why: string } | null = null;
  let stop: number | null = null;

  if (rules.trailing !== undefined) {
    const s = bet.high.price * (1 - rules.trailing);
    stop = Math.max(stop ?? 0, s);
    const fired = p.price <= s;
    const rule = `Sell when it falls ${pct(rules.trailing)} from its highest price since you bought (${money(bet.high.price, currency)} on ${bet.high.date})`;
    out.push({ kind: 'stop', rule, text: `Keep a stop order at ${money(s, currency)}`, price: s, shares: null, fired });
    if (fired) sellAll = `${p.name} fell ${pct(1 - p.price / bet.high.price)} from its high, your rule sells at ${pct(rules.trailing)}`;
  }
  if (rules.stopLoss !== undefined && bet.paid !== null) {
    const s = bet.paid * (1 - rules.stopLoss);
    stop = Math.max(stop ?? 0, s);
    const fired = p.price <= s;
    const rule = `Sell when it is ${pct(rules.stopLoss)} below what you paid (${money(bet.paid, currency)} a share on average)`;
    out.push({ kind: 'stop', rule, text: `Keep a stop order at ${money(s, currency)}`, price: s, shares: null, fired });
    if (fired && !sellAll) sellAll = `${p.name} is ${pct(1 - p.price / bet.paid)} below what you paid, your rule sells at ${pct(rules.stopLoss)}`;
  }
  if (rules.takeProfit && bet.paid !== null) {
    const limit = bet.paid * (1 + rules.takeProfit.gain);
    const shares = Math.floor(p.shares * rules.takeProfit.part);
    const fired = p.price >= limit;
    const rule = `Sell ${portion(rules.takeProfit.part)} when it is ${pct(rules.takeProfit.gain)} above what you paid`;
    out.push({ kind: 'limit', rule, text: `Keep a limit sell order for ${shares} shares at ${money(limit, currency)}`, price: limit, shares, fired });
    if (fired) sellPart = { part: rules.takeProfit.part, why: `${p.name} is ${pct(p.price / bet.paid - 1)} above what you paid, your rule takes profit at ${pct(rules.takeProfit.gain)}` };
  }
  if (rules.timeLimit !== undefined && bet.since) {
    const due = addMonths(bet.since, rules.timeLimit);
    const behind = bet.excess !== null && bet.excess < 0;
    const fired = today >= due && behind;
    const rule = `After ${rules.timeLimit} months, sell if it is behind the benchmark`;
    const state = bet.excess === null ? 'Lens cannot compare it with the benchmark yet' : behind ? `it is ${pct(-bet.excess)} behind so far` : `it is ${pct(bet.excess)} ahead so far`;
    out.push({ kind: 'date', rule, text: today >= due ? `Due since ${due}: ${state}` : `Due on ${due}; ${state}`, price: null, shares: null, fired });
    if (fired && !sellAll) sellAll = `${p.name} is behind the benchmark after ${rules.timeLimit} months, your rule sells then`;
  }

  let step: Step | null = null;
  if (sellAll) step = { uuid: p.uuid, name: p.name, side: 'sell', amount: Math.round(p.value), reasons: [{ rule: 'exit', text: sellAll }] };
  else if (sellPart) step = { uuid: p.uuid, name: p.name, side: 'sell', amount: Math.round(p.value * sellPart.part), reasons: [{ rule: 'exit', text: sellPart.why }] };
  return { bet, instructions: out, step, stop };
}

export interface Replay {
  /** the rule in words */
  rule: string;
  /** the month-end the rule would have sold at, or null when it never fired */
  sold: PricePoint | null;
  part: number;
  /** what selling then gives against holding until today, for today's shares */
  againstHold: number;
  /** the gain the sale would have realized, for today's shares */
  gain: number;
}

/** The month-end prices since the first open lot. */
const since = (bet: Bet) => bet.position.history.filter((p) => !bet.since || p.date >= bet.since);

/** What a rule would have done on the holding's month-end prices since the first lot (design D3b): hindsight. */
export function replay(bet: Bet, rules: ExitRules): Replay {
  const points = since(bet);
  const shares = bet.position.shares;
  const now = bet.position.price;
  const entry = bet.paid ?? points[0]?.price ?? now;
  let high = points[0]?.price ?? now;
  let sold: PricePoint | null = null;
  let part = 1;
  let words = '';
  for (const p of points.slice(1)) {
    high = Math.max(high, p.price);
    if (rules.trailing !== undefined && p.price <= high * (1 - rules.trailing)) {
      sold = { date: p.date, price: p.price };
      break;
    }
    if (rules.stopLoss !== undefined && p.price <= entry * (1 - rules.stopLoss)) {
      sold = { date: p.date, price: p.price };
      break;
    }
    if (rules.takeProfit && p.price >= entry * (1 + rules.takeProfit.gain)) {
      sold = { date: p.date, price: p.price };
      part = rules.takeProfit.part;
      break;
    }
  }
  if (rules.trailing !== undefined) words = `Sell after a fall of ${pct(rules.trailing)} from the high`;
  else if (rules.stopLoss !== undefined) words = `Sell ${pct(rules.stopLoss)} below what you paid`;
  else if (rules.takeProfit) words = `Sell ${portion(rules.takeProfit.part)} at ${pct(rules.takeProfit.gain)} above what you paid`;
  const sharesSold = shares * part;
  return {
    rule: words,
    sold,
    part,
    againstHold: sold ? (sold.price - now) * sharesSold : 0,
    gain: sold ? (sold.price - entry) * sharesSold : 0
  };
}

/** How often a stop this far below the running high was hit, and how often the price came back above that high. */
export function whipsaw(bet: Bet, distance: number): { hits: number; recovered: number; years: number } {
  const points = since(bet);
  let hits = 0;
  let recovered = 0;
  let high = points[0]?.price ?? 0;
  let waiting: number | null = null;
  for (const p of points.slice(1)) {
    if (waiting !== null && p.price > waiting) {
      recovered++;
      waiting = null;
    }
    if (waiting === null && p.price <= high * (1 - distance)) {
      hits++;
      waiting = high;
      high = p.price;
      continue;
    }
    high = Math.max(high, p.price);
  }
  const first = points[0]?.date;
  const last = points.at(-1)?.date;
  const years = first && last ? (Date.parse(last) - Date.parse(first)) / 31_557_600_000 : 0;
  return { hits, recovered, years };
}

/** The usual size of a monthly move, as a fraction: the standard deviation of the month-end returns. */
export function monthlySwing(bet: Bet): number | null {
  const points = since(bet);
  if (points.length < 4) return null;
  const r = points.slice(1).map((p, i) => p.price / points[i].price - 1);
  const mean = r.reduce((a, x) => a + x, 0) / r.length;
  return Math.sqrt(r.reduce((a, x) => a + (x - mean) ** 2, 0) / (r.length - 1));
}

export const PRESETS: { label: string; rules: ExitRules }[] = [
  { label: 'Protect gains: sell after a 15% fall from the high', rules: { trailing: 0.15 } },
  { label: 'Protect gains: sell after a 20% fall from the high', rules: { trailing: 0.2 } },
  { label: 'Protect gains: sell after a 25% fall from the high', rules: { trailing: 0.25 } },
  { label: 'Cap the loss: sell 15% below what I paid', rules: { stopLoss: 0.15 } },
  { label: 'Take profit: sell half at 50% above what I paid', rules: { takeProfit: { gain: 0.5, part: 0.5 } } },
  { label: 'Time limit: after 24 months, sell if behind the benchmark', rules: { timeLimit: 24 } }
];

/** Gains realized in the calendar year of the valuation date, from the closed trades. */
export function gainsThisYear(data: PageData, year: string): number {
  const results = data.performance.results;
  const result = results.find((r) => r.period.kind === 'SINCE_FIRST_TRADE') ?? results.at(-1);
  let sum = 0;
  type End = string | { date: string } | null;
  for (const i of (result?.instruments ?? []) as unknown as { trades?: { status: string; end: End; profitLoss: number | null }[] }[]) {
    for (const t of i.trades ?? []) {
      // the page data writes a date and time as { date, time }
      const end = typeof t.end === 'string' ? t.end : t.end?.date ?? null;
      if (t.status !== 'open' && end && end.startsWith(year) && t.profitLoss !== null) sum += t.profitLoss;
    }
  }
  return sum;
}

export interface Choices {
  /** the gain (negative: loss) a sale of all of it realizes now; null without purchases on record */
  gain: number | null;
  /** the tax of a sale now at the rate, never below zero; null without a rate */
  tax: number | null;
  /** for a loss: the gains realized this year it could offset, and the tax that saves at the rate */
  offset: { gains: number; saves: number | null } | null;
  /** the switch into the benchmark: tax now and fee difference, when the page data has it */
  excess: number | null;
}

/** The figures of hold, sell now and move into the core for a bet with no rule (design D3c). */
export function choices(data: PageData, bet: Bet): Choices {
  const gain = bet.lots.length ? fifoGain(bet.lots, bet.lots.reduce((a, l) => a + l.current, 0)) : null;
  const rate = data.performance.taxRate?.rate ?? null;
  const tax = rate === null || gain === null ? null : Math.max(0, gain) * rate;
  const year = (data.performance.valuationDate ?? data.generatedAt).slice(0, 4);
  let offset: Choices['offset'] = null;
  if (gain !== null && gain < 0) {
    const gains = Math.max(0, gainsThisYear(data, year));
    offset = { gains, saves: rate === null ? null : Math.min(-gain, gains) * rate };
  }
  return { gain, tax, offset, excess: bet.excess };
}
