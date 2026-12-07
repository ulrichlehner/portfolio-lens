// "What do I own?": the look-through of the page data, shaped for the view and its treemap. Shares are fractions of
// everything the person owns (the denominator of the look-through) unless a name says otherwise.
import type { PageData } from './data';
import { squarify, type Rect } from './treemap';

export interface Contribution {
  origin: string;
  direct: boolean;
  share: number;
  value: number;
}

export interface Company {
  key: string;
  label: string;
  share: number;
  total: number;
  direct: number;
  contributions: Contribution[];
  /** weight in the benchmark fund; null without its composition */
  benchmarkShare: number | null;
  sector: Group | null;
  country: Group | null;
}

export interface Group {
  key: string;
  label: string;
  share: number;
  /** the group's companies, largest first */
  companies: Company[];
}

export type OtherKind = 'CASH_OR_OTHER' | 'UNRESOLVED' | 'UNGROUPED_EQUITY';

export interface Other {
  kind: OtherKind;
  key: string;
  share: number;
  value: number;
}

export interface Fund {
  name: string;
  share: number;
  value: number;
  lookedThrough: number;
}

export interface Owned {
  currency: string;
  total: number;
  companies: Company[];
  sectors: Group[];
  countries: Group[];
  others: Other[];
  funds: Fund[];
  /** companies' share of everything */
  companiesShare: number;
  /** the part of the companies held directly, as a share of everything */
  directShare: number;
  directCount: number;
  benchmarkMix: { known: number; SECTOR: MixRow[]; COUNTRY: MixRow[] } | null;
}

export interface MixRow {
  key: string;
  label: string;
  share: number;
}

interface RawRow {
  key: string;
  label: string;
  share: number | null;
  total?: number;
  direct?: number;
  value?: number;
  category?: string;
  groupKind?: string;
  contributions?: Contribution[];
  companies?: { key: string }[];
  benchmarkShare?: number | null;
}

interface RawView {
  currencyCode: string;
  denominator: { amount: number } | null;
  rows: RawRow[];
}

/** The look-through of the page data for this view; null when nothing was looked through yet. */
export function owned(data: PageData): Owned | null {
  const views = data.lookThrough as unknown as Record<string, RawView>;
  const company = views.COMPANY;
  if (!company || !company.denominator || company.denominator.amount <= 0) return null;
  const companies: Company[] = company.rows
    .filter((r) => !r.category && (r.share ?? 0) > 0)
    .map((r) => ({
      key: r.key,
      label: r.label,
      share: r.share ?? 0,
      total: r.total ?? 0,
      direct: r.direct ?? 0,
      contributions: (r.contributions ?? []).map((c) => ({ origin: c.origin, direct: c.direct, share: c.share, value: c.value })),
      benchmarkShare: r.benchmarkShare ?? null,
      sector: null,
      country: null
    }))
    .sort((a, b) => b.share - a.share);
  if (companies.length === 0) return null;
  const byKey = new Map(companies.map((c) => [c.key, c]));
  const groups = (view: RawView | undefined, set: (c: Company, g: Group) => void): Group[] =>
    (view?.rows ?? [])
      .filter((r) => !r.category && r.companies && (r.share ?? 0) > 0)
      .map((r) => {
        const g: Group = { key: r.key, label: r.label, share: r.share ?? 0, companies: [] };
        for (const ref of r.companies ?? []) {
          const c = byKey.get(ref.key);
          if (c) {
            g.companies.push(c);
            set(c, g);
          }
        }
        g.companies.sort((a, b) => b.share - a.share);
        return g;
      })
      .filter((g) => g.companies.length > 0)
      .sort((a, b) => b.share - a.share);
  const sectors = groups(views.SECTOR, (c, g) => (c.sector = g));
  const countries = groups(views.COUNTRY, (c, g) => (c.country = g));
  const others: Other[] = company.rows
    .filter((r) => r.category && (r.share ?? 0) > 0)
    .map((r) => ({ kind: r.category as OtherKind, key: r.key, share: r.share ?? 0, value: r.value ?? 0 }));
  const raw = (data as unknown as { funds?: Fund[]; benchmarkMix?: Owned['benchmarkMix'] });
  const total = company.denominator.amount;
  const direct = companies.reduce((a, c) => a + c.direct, 0);
  return {
    currency: company.currencyCode,
    total,
    companies,
    sectors,
    countries,
    others,
    funds: (raw.funds ?? []).slice().sort((a, b) => b.value - a.value),
    companiesShare: companies.reduce((a, c) => a + c.share, 0),
    directShare: direct / total,
    directCount: companies.filter((c) => c.direct > 0).length,
    benchmarkMix: raw.benchmarkMix ?? null
  };
}

/** The share of everything the n largest companies make up. */
export const topShare = (o: Owned, n: number) => o.companies.slice(0, n).reduce((a, c) => a + c.share, 0);

// ---- the treemap ----

export type By = 'sector' | 'country';

export interface Box {
  key: string;
  kind: 'company' | 'rest' | 'other';
  label: string;
  share: number;
  rect: Rect;
  /** 1 (largest) to 4 (smallest): the colour step */
  level: number;
  /** the directly held fraction of the box, for companies */
  directFraction: number;
  group: TreeGroup | null;
  company?: Company;
  other?: Other;
  /** the companies inside a "smaller companies" box, largest first */
  members?: Company[];
}

export interface TreeGroup {
  key: string;
  label: string;
  share: number;
  rect: Rect;
  /** whether the group shows its label, laid over its top left corner */
  header: boolean;
}

export interface Tree {
  groups: TreeGroup[];
  boxes: Box[];
}

/** Countries after the largest few are merged into one group, so the treemap stays readable. */
export const COUNTRY_GROUPS = 7;
export const OTHER_COUNTRIES = 'group:country:other';
export const HEADER = 22;

export const level = (share: number) => (share >= 0.05 ? 1 : share >= 0.024 ? 2 : share >= 0.01 ? 3 : 4);

/** The groups of the treemap for a grouping: line of business, or the largest countries and the rest together. */
export function treeGroups(o: Owned, by: By): Group[] {
  const base = by === 'sector' ? o.sectors : o.countries;
  const grouped = new Set(base.flatMap((g) => g.companies.map((c) => c.key)));
  const ungrouped = o.companies.filter((c) => !grouped.has(c.key));
  let list = base.slice();
  if (by === 'country' && list.length > COUNTRY_GROUPS + 1) {
    const rest = list.slice(COUNTRY_GROUPS);
    const companies = rest.flatMap((g) => g.companies).sort((a, b) => b.share - a.share);
    list = list.slice(0, COUNTRY_GROUPS).concat({ key: OTHER_COUNTRIES, label: '', share: rest.reduce((a, g) => a + g.share, 0), companies });
  }
  if (ungrouped.length)
    list.push({ key: `group:${by}:unknown`, label: '', share: ungrouped.reduce((a, c) => a + c.share, 0), companies: ungrouped });
  return list;
}

/**
 * The treemap of everything owned in a frame of the given size, or of one group alone. Companies whose box would be
 * smaller than minArea (a fraction of the frame) join one "smaller companies" box per group.
 */
export function tree(o: Owned, by: By, frame: { w: number; h: number }, minArea: number, zoom: string | null = null): Tree {
  const all = treeGroups(o, by);
  const zoomed = zoom ? all.find((g) => g.key === zoom) : undefined;
  type Top = { group: Group | null; other: Other | null; share: number };
  const tops: Top[] = zoomed
    ? [{ group: zoomed, other: null, share: zoomed.share }]
    : [...all.map((g) => ({ group: g, other: null, share: g.share })), ...o.others.map((x) => ({ group: null, other: x, share: x.share }))];
  const totalShare = tops.reduce((a, t) => a + t.share, 0);
  const frameArea = frame.w * frame.h;
  const groups: TreeGroup[] = [];
  const boxes: Box[] = [];
  for (const placed of squarify(tops, (t) => t.share, { x: 0, y: 0, w: frame.w, h: frame.h })) {
    const { group, other } = placed.item;
    const r = placed.rect;
    if (other) {
      boxes.push({ key: other.key, kind: 'other', label: '', share: other.share, rect: r, level: 4, directFraction: 0, group: null, other });
      continue;
    }
    if (!group) continue;
    const min = minArea * frameArea;
    const perShare = frameArea / totalShare;
    const big = group.companies.filter((c) => c.share * perShare >= min);
    const small = group.companies.filter((c) => c.share * perShare < min);
    // a single small company keeps its own box: a merged box of one would hide its name for nothing
    if (small.length === 1) big.push(small.pop()!);
    const kids: { company?: Company; members?: Company[]; share: number }[] = big.map((c) => ({ company: c, share: c.share }));
    if (small.length) kids.push({ members: small, share: small.reduce((a, c) => a + c.share, 0) });
    const header = !zoomed && kids.length > 1 && r.w > 72 && r.h > 56;
    const tg: TreeGroup = { key: group.key, label: group.label, share: group.share, rect: r, header };
    groups.push(tg);
    // the label sits over the group's first boxes, so every box keeps an area exactly proportional to its share
    const inner = r;
    // the "smaller companies" box goes last, after the named ones, whatever its size
    const restKid = kids.find((k) => k.members);
    let placedKids = squarify(kids, (k) => k.share, inner);
    if (restKid) {
      const namedShare = kids.filter((k) => k.company).reduce((a, k) => a + k.share, 0);
      const fraction = namedShare / (namedShare + restKid.share);
      const wide = inner.w >= inner.h;
      const head = wide ? { ...inner, w: inner.w * fraction } : { ...inner, h: inner.h * fraction };
      const tail = wide ? { ...inner, x: inner.x + head.w, w: inner.w - head.w } : { ...inner, y: inner.y + head.h, h: inner.h - head.h };
      placedKids = squarify(kids.filter((k) => k.company), (k) => k.share, head).concat([{ item: restKid, rect: tail }]);
    }
    for (const k of placedKids) {
      const c = k.item.company;
      if (c)
        boxes.push({ key: c.key, kind: 'company', label: c.label, share: c.share, rect: k.rect, level: level(c.share), directFraction: c.total ? c.direct / c.total : 0, group: tg, company: c });
      else
        boxes.push({ key: `rest|${group.key}`, kind: 'rest', label: '', share: k.item.share, rect: k.rect, level: 4, directFraction: 0, group: tg, members: k.item.members });
    }
  }
  return { groups, boxes };
}

/** The box next to `from` in a direction, by the centres of the boxes; null at the edge. */
export function neighbour(boxes: Box[], from: Box, dx: number, dy: number): Box | null {
  const cx = (b: Box) => b.rect.x + b.rect.w / 2;
  const cy = (b: Box) => b.rect.y + b.rect.h / 2;
  let best: Box | null = null;
  let bestScore = Infinity;
  for (const b of boxes) {
    if (b === from) continue;
    const ddx = cx(b) - cx(from);
    const ddy = cy(b) - cy(from);
    const along = ddx * dx + ddy * dy;
    if (along <= 0) continue;
    const across = Math.abs(ddx * dy) + Math.abs(ddy * dx);
    const score = along + 2 * across;
    if (score < bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}
