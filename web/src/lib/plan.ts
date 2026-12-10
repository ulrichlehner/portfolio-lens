// "What should I do?": the person's plan (change add-action-plan, design D2, D2a). A plan is a tree of groups and
// holdings with targets, bands and maximums, plus limits and how to treat tax. Several named plans (scenarios) are kept
// in the browser and can be saved to and loaded from a file. Nothing is sent anywhere.
import type { PageData } from './data';
import { tryHoldings, type TryHolding } from './trade';

/** Exit rules of a holding held as a bet (design D3a). Fractions: 0.2 is 20 %. */
export interface ExitRules {
  /** sell when the price falls this far below its highest price since the first open lot */
  trailing?: number;
  /** sell when the price is this far below the average price paid */
  stopLoss?: number;
  /** sell `part` of the holding when the price is `gain` above the average price paid */
  takeProfit?: { gain: number; part: number };
  /** after this many months since the first open lot, sell if behind the benchmark */
  timeLimit?: number;
}

export interface HoldingNode {
  kind: 'holding';
  id: string;
  /** PP's instrument id */
  uuid: string;
  name: string;
  /** largest share of all the money, as a fraction */
  max?: number;
  exit?: ExitRules;
}

export interface GroupNode {
  kind: 'group';
  id: string;
  name: string;
  /** share of the parent, as a fraction */
  target?: number;
  /** allowed distance from the target in points of the parent, as a fraction; default 0.05 */
  band?: number;
  /** largest share of all the money, as a fraction */
  max?: number;
  children: PlanNode[];
}

export type PlanNode = GroupNode | HoldingNode;

export interface Limits {
  /** largest company through all funds and directly, as a share of the money */
  company: number;
  /** largest line of business */
  business: number;
  /** smallest position worth keeping */
  smallest: number;
}

export interface Plan {
  name: string;
  root: GroupNode;
  limits: Limits;
  /** money the person invests each month, in the reporting currency; 0 for none */
  monthly: number;
  /** months of new money that may close a gap before a sale is proposed */
  horizon: number;
  /** prefer new money over sales */
  newMoneyFirst: boolean;
  /** a sale whose tax is above this is not proposed for a small position */
  smallTaxCap: number;
}

export interface PlanFile {
  version: 1;
  active: string;
  plans: Plan[];
}

export const DEFAULT_BAND = 0.05;
export const DEFAULT_LIMITS: Limits = { company: 0.05, business: 0.25, smallest: 0.005 };
export const STORAGE_KEY = 'lens-plan';

let counter = 0;
export const newId = () => `n${Date.now().toString(36)}${(counter++).toString(36)}`;

const round = (v: number, step = 0.01) => Math.round(v / step) * step;

/** All holding nodes of a tree, depth first. */
export function holdingsOf(node: PlanNode): HoldingNode[] {
  return node.kind === 'holding' ? [node] : node.children.flatMap(holdingsOf);
}

/** The node with an id, and its parent. */
export function find(root: GroupNode, id: string): { node: PlanNode; parent: GroupNode | null } | null {
  if (root.id === id) return { node: root, parent: null };
  for (const child of root.children) {
    if (child.id === id) return { node: child, parent: root };
    if (child.kind === 'group') {
      const found = find(child, id);
      if (found) return found;
    }
  }
  return null;
}

/** The value of each node in the tree: a holding's value, a group's the sum of its children. */
export function valuesOf(root: GroupNode, value: (uuid: string) => number): Map<string, number> {
  const out = new Map<string, number>();
  const walk = (node: PlanNode): number => {
    const v = node.kind === 'holding' ? value(node.uuid) : node.children.reduce((a, c) => a + walk(c), 0);
    out.set(node.id, v);
    return v;
  };
  walk(root);
  return out;
}

/** The core and the bets as the Strategy view sorts them, by holding name. */
function coreNames(data: PageData): Set<string> | null {
  const rows = data.strategy?.bets?.rows;
  if (!rows || rows.length === 0) return null;
  return new Set(rows.filter((r) => r.core).flatMap((r) => r.members.map((m) => m.name)));
}

/**
 * The first plan (design D2): the core and the bets as Lens sorts them, at today's shares rounded to whole percent,
 * with the default limits, so that nothing is due until the person changes something.
 */
export function defaultPlan(data: PageData, holdings: TryHolding[] = tryHoldings(data)): Plan {
  const core = coreNames(data);
  const total = holdings.reduce((a, h) => a + h.value, 0);
  const leaf = (h: TryHolding): HoldingNode => ({ kind: 'holding', id: newId(), uuid: h.uuid, name: h.name });
  const inCore = holdings.filter((h) => (core ? core.has(h.name) : h.kind === 'FUND'));
  const bets = holdings.filter((h) => !inCore.includes(h));
  const share = (list: TryHolding[]) => (total > 0 ? list.reduce((a, h) => a + h.value, 0) / total : 0);
  const coreShare = round(share(inCore));
  const groups: GroupNode[] = [];
  if (inCore.length) groups.push({ kind: 'group', id: newId(), name: 'Core', target: bets.length ? coreShare : 1, band: DEFAULT_BAND, children: inCore.map(leaf) });
  if (bets.length) groups.push({ kind: 'group', id: newId(), name: 'Bets', target: inCore.length ? round(1 - coreShare) : 1, band: DEFAULT_BAND, children: bets.map(leaf) });
  return {
    name: 'As today',
    root: { kind: 'group', id: newId(), name: 'Everything', children: groups },
    limits: { ...DEFAULT_LIMITS },
    monthly: 0,
    horizon: 12,
    newMoneyFirst: true,
    smallTaxCap: 50
  };
}

/** The holdings no node of the plan names, largest first. */
export function notInPlan(plan: Plan, holdings: TryHolding[]): TryHolding[] {
  const named = new Set(holdingsOf(plan.root).map((h) => h.uuid));
  return holdings.filter((h) => !named.has(h.uuid));
}

const isFraction = (v: unknown) => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1);

function validNode(n: unknown): n is PlanNode {
  if (typeof n !== 'object' || n === null) return false;
  const node = n as Record<string, unknown>;
  if (typeof node.id !== 'string' || typeof node.name !== 'string' || !isFraction(node.max)) return false;
  if (node.kind === 'holding') {
    if (typeof node.uuid !== 'string') return false;
    const e = node.exit as Record<string, unknown> | undefined;
    if (e === undefined) return true;
    if (typeof e !== 'object' || e === null) return false;
    if (!isFraction(e.trailing) || !isFraction(e.stopLoss)) return false;
    if (e.timeLimit !== undefined && !(typeof e.timeLimit === 'number' && e.timeLimit > 0)) return false;
    const tp = e.takeProfit as Record<string, unknown> | undefined;
    return tp === undefined || (typeof tp.gain === 'number' && tp.gain > 0 && isFraction(tp.part));
  }
  if (node.kind === 'group') {
    if (!isFraction(node.target) || !isFraction(node.band) || !Array.isArray(node.children)) return false;
    return node.children.every(validNode);
  }
  return false;
}

function validPlan(p: unknown): p is Plan {
  if (typeof p !== 'object' || p === null) return false;
  const plan = p as Record<string, unknown>;
  const limits = plan.limits as Record<string, unknown> | undefined;
  return (
    typeof plan.name === 'string' &&
    validNode(plan.root) &&
    (plan.root as PlanNode).kind === 'group' &&
    !!limits &&
    isFraction(limits.company) &&
    isFraction(limits.business) &&
    isFraction(limits.smallest) &&
    typeof plan.monthly === 'number' &&
    plan.monthly >= 0 &&
    typeof plan.horizon === 'number' &&
    plan.horizon >= 0 &&
    typeof plan.newMoneyFirst === 'boolean' &&
    typeof plan.smallTaxCap === 'number'
  );
}

/** A plan file from text; null when it is not one. */
export function parsePlanFile(text: string): PlanFile | null {
  try {
    const f = JSON.parse(text) as Record<string, unknown>;
    if (f.version !== 1 || !Array.isArray(f.plans) || f.plans.length === 0 || !f.plans.every(validPlan)) return null;
    const plans = f.plans as Plan[];
    const active = typeof f.active === 'string' && plans.some((p) => p.name === f.active) ? f.active : plans[0].name;
    return { version: 1, active, plans };
  } catch {
    return null;
  }
}

export const planFileText = (file: PlanFile) => JSON.stringify(file, null, 2) + '\n';

/** The plans kept in the browser, or a file with the default plan. */
export function loadPlans(data: PageData, storage: Pick<Storage, 'getItem'> | null = safeStorage()): PlanFile {
  const text = storage?.getItem(STORAGE_KEY);
  const file = text ? parsePlanFile(text) : null;
  if (file) return file;
  const plan = defaultPlan(data);
  return { version: 1, active: plan.name, plans: [plan] };
}

export function savePlans(file: PlanFile, storage: Pick<Storage, 'setItem'> | null = safeStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(file));
  } catch {
    // a full or blocked storage keeps the plan for this visit only
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export const activePlan = (file: PlanFile) => file.plans.find((p) => p.name === file.active) ?? file.plans[0];

/** A name not used yet: "Name", "Name 2", ... */
export function freeName(file: PlanFile, name: string): string {
  const used = new Set(file.plans.map((p) => p.name));
  if (!used.has(name)) return name;
  let n = 2;
  while (used.has(`${name} ${n}`)) n++;
  return `${name} ${n}`;
}

/** A copy of a plan with new ids. */
export function copyPlan(plan: Plan, name: string): Plan {
  const copy = (node: PlanNode): PlanNode =>
    node.kind === 'holding' ? { ...node, id: newId(), exit: node.exit ? { ...node.exit } : undefined } : { ...node, id: newId(), children: node.children.map(copy) };
  return { ...plan, name, limits: { ...plan.limits }, root: copy(plan.root) as GroupNode };
}

/** Problems a person should fix: targets of a group's children that do not add up to 100 %. */
export function problems(root: GroupNode): { id: string; name: string; sum: number }[] {
  const out: { id: string; name: string; sum: number }[] = [];
  const walk = (g: GroupNode) => {
    const targeted = g.children.filter((c) => c.kind === 'group' && c.target !== undefined) as GroupNode[];
    const untargeted = g.children.length - targeted.length;
    const sum = targeted.reduce((a, c) => a + (c.target ?? 0), 0);
    if (targeted.length && (sum > 1.0001 || (untargeted === 0 && sum < 0.9999))) out.push({ id: g.id, name: g.name, sum });
    for (const c of g.children) if (c.kind === 'group') walk(c);
  };
  walk(root);
  return out;
}
