// "What should I do?": the steps that bring the portfolio back to the person's plan (change add-action-plan, design
// D1, D3). A step exists only when a rule of the plan asks for it, and it names that rule. Steps are computed one rule
// after the other on a working copy of the values, so each rule sees what the rules before it changed; at the end
// they are merged per holding, so a holding is never bought and sold in the same list.
import type { Owned } from './own';
import { DEFAULT_BAND, type GroupNode, holdingsOf, type Plan, type PlanNode, valuesOf } from './plan';
import type { TryHolding } from './trade';

export type RuleKind = 'company' | 'business' | 'max' | 'band' | 'small' | 'exit';

export interface Reason {
  rule: RuleKind;
  /** the plain sentence that says which rule asks for the step and what it measured */
  text: string;
}

export interface Step {
  uuid: string;
  name: string;
  side: 'buy' | 'sell';
  amount: number;
  reasons: Reason[];
}

/** Money to put in, split over the parts below their target, without a sale. */
export interface NewMoney {
  amount: number;
  split: { uuid: string; name: string; amount: number }[];
}

export interface Trigger {
  name: string;
  share: number;
  edge: number;
  direction: 'above' | 'below';
}

export interface Advice {
  steps: Step[];
  /** the split of the cash and the monthly amount, when there is any */
  newMoney: NewMoney | null;
  /** when no step is due: the band edge that is nearest */
  next: Trigger | null;
}

export interface Inputs {
  holdings: TryHolding[];
  /** cash in the accounts, in the reporting currency */
  cash: number;
  owned: Owned | null;
  /** the tax of selling an amount of a holding; null when unknown */
  taxOf: (uuid: string, amount: number) => number | null;
  /** sell steps from exit rules (exit.ts), applied first */
  exits: Step[];
}

/** Below this a move is noise: one euro, or 0.1 % of the money. */
const minimum = (total: number) => Math.max(1, total * 0.001);
const pct = (v: number) => `${(v < 0.01 ? Math.round(v * 10000) / 100 : Math.round(v * 1000) / 10).toLocaleString('en-US')}%`;
const pts = (v: number) => `${(Math.round(v * 1000) / 10).toLocaleString('en-US')} pp`;

class Book {
  readonly value = new Map<string, number>();
  readonly moves = new Map<string, { amount: number; reasons: Reason[] }>();
  constructor(
    holdings: TryHolding[],
    readonly names: Map<string, string>
  ) {
    for (const h of holdings) this.value.set(h.uuid, h.value);
  }
  get total() {
    let t = 0;
    for (const v of this.value.values()) t += v;
    return t;
  }
  get = (uuid: string) => this.value.get(uuid) ?? 0;
  /** a signed move: positive buys, negative sells; never sells more than is held */
  move(uuid: string, amount: number, reason: Reason) {
    const now = this.get(uuid);
    const a = Math.max(-now, amount);
    if (Math.abs(a) < 0.005) return;
    this.value.set(uuid, now + a);
    const m = this.moves.get(uuid) ?? { amount: 0, reasons: [] };
    m.amount += a;
    if (!m.reasons.some((r) => r.text === reason.text)) m.reasons.push(reason);
    this.moves.set(uuid, m);
  }
}

/**
 * Spreads a signed amount over the holdings under a node. A sale takes from every holding in proportion to its value,
 * so the mix inside stays as it is. A purchase follows the targets of the child groups when they all have one; else it
 * goes into the largest child that is not avoided, so one order does it instead of many small ones.
 */
function spread(book: Book, node: PlanNode, amount: number, reason: Reason, values: Map<string, number>, avoid: ReadonlySet<string> = new Set()) {
  if (node.kind === 'holding') return book.move(node.uuid, amount, reason);
  const kids = node.children.filter((k) => holdingsOf(k).length > 0);
  if (!kids.length) return;
  if (amount > 0) {
    const targeted = kids.filter((k) => k.kind === 'group' && k.target !== undefined) as GroupNode[];
    if (targeted.length === kids.length) {
      // the children furthest below their target first
      const parent = values.get(node.id) ?? 0;
      const after = parent + amount;
      const gaps = targeted.map((k) => Math.max(0, (k.target ?? 0) * after - (values.get(k.id) ?? 0)));
      const sum = gaps.reduce((a, g) => a + g, 0);
      targeted.forEach((k, i) => spread(book, k, sum > 0 ? (amount * gaps[i]) / sum : amount * (k.target ?? 0), reason, values, avoid));
      return;
    }
    const open = kids.filter((k) => !holdingsOf(k).every((h) => avoid.has(h.uuid)));
    const pool = open.length ? open : kids;
    const largest = pool.reduce((a, k) => ((values.get(k.id) ?? 0) > (values.get(a.id) ?? 0) ? k : a), pool[0]);
    return spread(book, largest, amount, reason, values, avoid);
  }
  const weights = kids.map((k) => values.get(k.id) ?? 0);
  const sum = weights.reduce((a, w) => a + w, 0);
  kids.forEach((k, i) => spread(book, k, sum > 0 ? (amount * weights[i]) / sum : amount / kids.length, reason, values, avoid));
}

function parentOf(root: GroupNode, id: string): GroupNode | null {
  for (const c of root.children) {
    if (c.id === id) return root;
    if (c.kind === 'group') {
      const p = parentOf(c, id);
      if (p) return p;
    }
  }
  return null;
}

/**
 * Where the money of a sale goes: the nearest group above the node sold that holds something else, so the mix of the
 * plan's levels stays as it is. Holdings in `avoid` (those that add to what a limit cuts) get it only when nothing
 * else is there.
 */
function sellInto(book: Book, plan: Plan, node: PlanNode, amount: number, reason: Reason, avoid: ReadonlySet<string> = new Set()) {
  const values = valuesOf(plan.root, book.get);
  spread(book, node, -amount, reason, values);
  const sold = new Set([...holdingsOf(node).map((h) => h.uuid), ...avoid]);
  let at: GroupNode | null = parentOf(plan.root, node.id);
  while (at && holdingsOf(at).every((h) => sold.has(h.uuid))) at = parentOf(plan.root, at.id);
  const to = at ?? null;
  if (!to) return;
  const others: GroupNode = { ...to, children: to.children.filter((c) => c.id !== node.id && !holdingsOf(c).every((h) => sold.has(h.uuid))) };
  if (!others.children.length) return;
  spread(book, others, amount, reason, valuesOf(plan.root, book.get), sold);
}

function nodeOfHolding(plan: Plan, uuid: string): PlanNode | null {
  return holdingsOf(plan.root).find((h) => h.uuid === uuid) ?? null;
}

/** Limits on the largest company and the largest line of business (design D3, rule 1). */
function limits(book: Book, plan: Plan, owned: Owned | null) {
  if (!owned || owned.total <= 0) return;
  const total = book.total;
  const byName = new Map<string, string>();
  for (const [uuid, name] of book.names) byName.set(name, uuid);
  const check = (label: string, exposure: { origin: string; value: number }[], limit: number, rule: 'company' | 'business', words: string) => {
    const sum = exposure.reduce((a, c) => a + c.value, 0);
    const share = sum / total;
    if (share <= limit + 0.0005) return;
    let excess = sum - limit * total;
    const reason = { rule, text: `${label} is ${pct(share)} of your money ${words}, your plan allows at most ${pct(limit)}` };
    // the holding where it weighs most first: a direct holding before a fund
    const per = new Map<string, number>();
    for (const c of exposure) per.set(c.origin, (per.get(c.origin) ?? 0) + c.value);
    const ranked = [...per]
      .map(([origin, v]) => ({ uuid: byName.get(origin), weight: v / Math.max(1, book.get(byName.get(origin) ?? '')) }))
      .filter((x): x is { uuid: string; weight: number } => !!x.uuid && book.get(x.uuid) > 0)
      .sort((a, b) => b.weight - a.weight);
    const adds = new Set(ranked.map((r) => r.uuid));
    for (const r of ranked) {
      if (excess <= minimum(total)) break;
      const node = nodeOfHolding(plan, r.uuid);
      if (!node) continue;
      const sale = Math.min(book.get(r.uuid), excess / Math.min(1, r.weight));
      sellInto(book, plan, node, sale, reason, adds);
      excess -= sale * Math.min(1, r.weight);
    }
  };
  const top = [...owned.companies].sort((a, b) => b.total - a.total)[0];
  if (top) check(top.label, top.contributions, plan.limits.company, 'company', 'through all funds and directly');
  const totals = new Map(owned.companies.map((c) => [c.key, c]));
  const sector = [...owned.sectors]
    .map((g) => ({ g, contributions: g.companies.flatMap((c) => totals.get(c.key)?.contributions ?? []) }))
    .sort((a, b) => b.contributions.reduce((s, c) => s + c.value, 0) - a.contributions.reduce((s, c) => s + c.value, 0))[0];
  if (sector) check(sector.g.label, sector.contributions, plan.limits.business, 'business', 'as a line of business');
}

/** Maximums on groups and holdings (design D2a). */
function maximums(book: Book, plan: Plan) {
  const walk = (node: PlanNode) => {
    const total = book.total;
    if (node.max !== undefined && total > 0) {
      const v = valuesOf(plan.root, book.get).get(node.id) ?? 0;
      if (v / total > node.max + 0.0005) {
        const reason = { rule: 'max' as const, text: `${node.name} is ${pct(v / total)} of your money, your plan allows at most ${pct(node.max)}` };
        sellInto(book, plan, node, v - node.max * total, reason);
      }
    }
    if (node.kind === 'group') node.children.forEach(walk);
  };
  walk(plan.root);
}

/** What a group's targeted children need: the signed move of each to reach its target, and whether one is out of band. */
function bandMoves(group: GroupNode, values: Map<string, number>) {
  const parent = values.get(group.id) ?? 0;
  const targeted = group.children.filter((c) => c.kind === 'group' && c.target !== undefined) as GroupNode[];
  const out = targeted.map((c) => {
    const v = values.get(c.id) ?? 0;
    const share = parent > 0 ? v / parent : 0;
    return { node: c, value: v, share, target: c.target!, band: c.band ?? DEFAULT_BAND, move: c.target! * parent - v };
  });
  // the child furthest from its target relative to that target first: it names the step
  const outside = out
    .filter((r) => Math.abs(r.share - r.target) > r.band + 0.00005)
    .sort((a, b) => Math.abs(b.share - b.target) / Math.max(b.target, 0.0001) - Math.abs(a.share - a.target) / Math.max(a.target, 0.0001));
  return { parent, rows: out, outside };
}

/** Bands, level by level from the top (design D3, rule 2), and new money first (rule 3). */
function bands(book: Book, plan: Plan, newMoney: { left: number; split: Map<string, number> }, isRoot: (g: GroupNode) => boolean) {
  const walk = (group: GroupNode) => {
    const values = valuesOf(plan.root, book.get);
    const { parent, rows, outside } = bandMoves(group, values);
    if (outside.length && parent > 0) {
      const o = outside[0];
      const where = isRoot(group) ? 'of your money' : `of ${group.name}`;
      const reason = {
        rule: 'band' as const,
        text: `${o.node.name} is ${pct(o.share)} ${where}, your plan says ${pct(o.target)} ± ${pts(o.band)}`
      };
      // buying alone: the parent grows until the most overweight child is back at its target
      const grown = Math.max(parent, ...rows.filter((r) => r.target > 0).map((r) => r.value / r.target));
      const need = grown - parent;
      if (plan.newMoneyFirst && need <= newMoney.left + 0.005) {
        for (const r of rows) {
          const buy = Math.max(0, r.target * grown - r.value);
          if (buy <= 0) continue;
          const before = new Map(book.value);
          spread(book, r.node, buy, reason, values);
          // new money is no step: take the purchases back out of the moves and into the split
          for (const [uuid, v] of book.value) {
            const added = v - (before.get(uuid) ?? 0);
            if (added > 0) {
              newMoney.split.set(uuid, (newMoney.split.get(uuid) ?? 0) + added);
              const m = book.moves.get(uuid)!;
              m.amount -= added;
              if (Math.abs(m.amount) < 0.005) book.moves.delete(uuid);
            }
          }
        }
        newMoney.left -= need;
      } else {
        for (const r of rows) if (r.move < 0) spread(book, r.node, r.move, reason, values);
        const after = valuesOf(plan.root, book.get);
        for (const r of rows) if (r.move > 0) spread(book, r.node, r.move, reason, after);
      }
    }
    for (const c of group.children) if (c.kind === 'group') walk(c);
  };
  walk(plan.root);
}

/** Small positions (design D3, rule 4): sold into the plan when the tax stays under the cap. */
function small(book: Book, plan: Plan, taxOf: Inputs['taxOf']) {
  const total = book.total;
  for (const h of holdingsOf(plan.root)) {
    const v = book.get(h.uuid);
    if (v <= 0 || v / total >= plan.limits.smallest) continue;
    const tax = taxOf(h.uuid, v);
    if (tax === null || tax > plan.smallTaxCap) continue;
    sellInto(book, plan, h, v, {
      rule: 'small',
      text: `${h.name} is ${pct(v / total)} of your money, below the ${pct(plan.limits.smallest)} your plan keeps`
    });
  }
}

/** The band edge nearest to being crossed, for "a step will be due when ..." (design D4). */
export function nearest(plan: Plan, value: (uuid: string) => number): Trigger | null {
  const values = valuesOf(plan.root, value);
  let best: (Trigger & { gap: number }) | null = null;
  const walk = (g: GroupNode) => {
    for (const r of bandMoves(g, values).rows) {
      const up = r.target + r.band - r.share;
      const down = r.share - (r.target - r.band);
      const gap = Math.min(up, down);
      if (!best || gap < best.gap) best = { name: r.node.name, share: r.share, edge: up <= down ? r.target + r.band : r.target - r.band, direction: up <= down ? 'above' : 'below', gap };
    }
    for (const c of g.children) if (c.kind === 'group') walk(c);
  };
  walk(plan.root);
  if (!best) return null;
  const { gap: _gap, ...trigger } = best as Trigger & { gap: number };
  return trigger;
}

/** The steps of a plan. */
export function advise(plan: Plan, inputs: Inputs): Advice {
  const names = new Map(inputs.holdings.map((h) => [h.uuid, h.name]));
  for (const h of holdingsOf(plan.root)) if (!names.has(h.uuid)) names.set(h.uuid, h.name);
  const book = new Book(inputs.holdings, names);
  const budget = Math.max(0, inputs.cash) + Math.max(0, plan.monthly) * Math.max(0, plan.horizon);
  const fresh = { left: budget, split: new Map<string, number>() };

  for (const e of inputs.exits) for (const r of e.reasons) book.move(e.uuid, e.side === 'sell' ? -e.amount : e.amount, r);
  limits(book, plan, inputs.owned);
  maximums(book, plan);
  bands(book, plan, fresh, (g) => g === plan.root);
  small(book, plan, inputs.taxOf);

  const total = book.total;
  const steps: Step[] = [];
  for (const [uuid, m] of book.moves) {
    if (Math.abs(m.amount) < minimum(total)) continue;
    steps.push({ uuid, name: names.get(uuid) ?? uuid, side: m.amount < 0 ? 'sell' : 'buy', amount: Math.round(Math.abs(m.amount)), reasons: m.reasons });
  }
  // sales first, then purchases, largest first
  steps.sort((a, b) => (a.side === b.side ? b.amount - a.amount : a.side === 'sell' ? -1 : 1));

  let newMoney: NewMoney | null = null;
  const cashNow = Math.max(0, inputs.cash) + Math.max(0, plan.monthly);
  if (cashNow > 0) newMoney = splitNewMoney(plan, inputs.holdings, cashNow, fresh.split, new Set(steps.filter((s) => s.side === 'sell').map((s) => s.uuid)));
  const next = steps.length ? null : nearest(plan, (u) => inputs.holdings.find((h) => h.uuid === u)?.value ?? 0);
  return { steps, newMoney, next };
}

/**
 * The next amount of new money: first where the bands need it (scaled to the amount), else by the targets so that the
 * mix moves toward the plan.
 */
export function splitNewMoney(plan: Plan, holdings: TryHolding[], amount: number, needs = new Map<string, number>(), avoid: ReadonlySet<string> = new Set()): NewMoney {
  const names = new Map(holdings.map((h) => [h.uuid, h.name]));
  for (const h of holdingsOf(plan.root)) if (!names.has(h.uuid)) names.set(h.uuid, h.name);
  let split: Map<string, number>;
  const need = [...needs.values()].reduce((a, v) => a + v, 0);
  if (need > 0.005) {
    split = new Map([...needs].map(([u, v]) => [u, (v / need) * amount]));
  } else {
    const book = new Book(holdings, names);
    // never into a holding that a step sells
    spread(book, plan.root, amount, { rule: 'band', text: '' }, valuesOf(plan.root, book.get), avoid);
    split = new Map([...book.moves].map(([u, m]) => [u, m.amount]));
  }
  const rows = [...split]
    .filter(([, v]) => v >= 1)
    .map(([uuid, v]) => ({ uuid, name: names.get(uuid) ?? uuid, amount: Math.round(v) }))
    .sort((a, b) => b.amount - a.amount);
  return { amount: Math.round(amount), split: rows };
}
