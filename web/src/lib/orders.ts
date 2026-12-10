// The order list of "What should I do?" (change add-action-plan, design D6): the steps and the standing orders of the
// exit rules as orders to type into the broker. Shares are rounded down at the last price; funds take amounts. The list
// carries no account number, and nothing is sent.
import type { Step } from './actions';
import type { ExitStatus, Position } from './exit';

export interface Order {
  isin: string;
  name: string;
  side: 'Buy' | 'Sell';
  type: 'Market or limit' | 'Stop' | 'Limit';
  /** the amount in the reporting currency; null for a standing order of shares */
  amount: number | null;
  /** about how many shares; null where the broker takes an amount */
  shares: number | null;
  /** the last price, or the stop or limit price */
  price: number | null;
  /** the suggested limit for a step: 1 % beyond the last price */
  limit: number | null;
  priceDate: string | null;
  note: string;
}

const LIMIT_ROOM = 0.01;
const cents = (v: number) => Math.round(v * 100) / 100;

export function ordersOf(steps: Step[], exits: ExitStatus[], positions: Position[], kinds: Map<string, string>): Order[] {
  const byUuid = new Map(positions.map((p) => [p.uuid, p]));
  const out: Order[] = [];
  for (const s of steps) {
    const p = byUuid.get(s.uuid);
    const price = p?.price ?? null;
    const fund = kinds.get(s.uuid) === 'FUND';
    const shares = price && !fund ? Math.floor(s.amount / price) : null;
    out.push({
      isin: p?.isin ?? '',
      name: s.name,
      side: s.side === 'buy' ? 'Buy' : 'Sell',
      type: 'Market or limit',
      amount: s.amount,
      shares: shares === 0 ? null : shares,
      price,
      limit: price === null ? null : cents(price * (s.side === 'buy' ? 1 + LIMIT_ROOM : 1 - LIMIT_ROOM)),
      priceDate: p?.history.at(-1)?.date ?? null,
      note: s.reasons.map((r) => r.text).join('; ')
    });
  }
  for (const e of exits) {
    const p = e.bet.position;
    if (e.step) continue;
    if (e.stop !== null) {
      out.push({ isin: p.isin ?? '', name: p.name, side: 'Sell', type: 'Stop', amount: null, shares: Math.floor(p.shares), price: cents(e.stop), limit: null, priceDate: p.history.at(-1)?.date ?? null, note: 'Standing order: keep it at the broker and change it when Lens shows a new price' });
    }
    for (const i of e.instructions) {
      if (i.kind !== 'limit' || i.price === null || !i.shares) continue;
      out.push({ isin: p.isin ?? '', name: p.name, side: 'Sell', type: 'Limit', amount: null, shares: i.shares, price: cents(i.price), limit: cents(i.price), priceDate: p.history.at(-1)?.date ?? null, note: 'Standing order: ' + i.rule });
    }
  }
  return out;
}

const field = (v: string | number | null) => {
  const text = v === null ? '' : String(v);
  return /[",\n;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** The order list as CSV: a header row and one row per order. */
export function csv(orders: Order[], currency: string): string {
  const head = ['ISIN', 'Name', 'Side', 'Type', `Amount (${currency})`, 'Shares', `Price (${currency})`, `Limit (${currency})`, 'Price date', 'Why'];
  const rows = orders.map((o) => [o.isin, o.name, o.side, o.type, o.amount, o.shares, o.price, o.limit, o.priceDate, o.note].map(field).join(','));
  return [head.map(field).join(','), ...rows].join('\n') + '\n';
}

/** The order list as plain text to copy. */
export function text(orders: Order[], currency: string): string {
  const fmt = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(v);
  return orders
    .map((o) => {
      const what = o.amount !== null ? fmt(o.amount) + (o.shares ? ` (about ${o.shares} shares)` : '') : `${o.shares} shares`;
      const at = o.type === 'Stop' ? ` stop at ${fmt(o.price!)}` : o.type === 'Limit' ? ` limit ${fmt(o.price!)}` : o.limit !== null ? `, limit about ${fmt(o.limit)}` : '';
      return `${o.side} ${what} of ${o.name}${o.isin ? ` (${o.isin})` : ''}${at}`;
    })
    .join('\n');
}
