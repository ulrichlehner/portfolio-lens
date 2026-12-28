// "Do I hold ...?" (change add-company-search): finds what the person holds in the page data, directly or inside funds,
// by name, stock symbol, ISIN and WKN, and says how sure a "not found" is. No request leaves the page.
import type { PageData } from './data';
import type { Owned } from './own';

/** One way the person holds something: directly, or inside one of their funds. Shares are of everything they own. */
export interface Part {
  name: string;
  direct: boolean;
  share: number;
  value: number;
}

/**
 * A company; a fund the person holds; anything else that Lens ties to no company; or a holding Lens has no value for.
 */
export type HitKind = 'company' | 'fund' | 'other' | 'unvalued';

export interface Entry {
  key: string;
  kind: HitKind;
  label: string;
  share: number;
  value: number;
  /** largest first */
  parts: Part[];
  names: string[];
  isins: string[];
  symbols: string[];
  wkns: string[];
}

/** What a missing company could still hide in. */
export interface Open {
  /** the part not looked inside or not tied to a company, as a share of everything */
  share: number;
  /** the holdings that part sits in, largest first */
  names: string[];
  /** holdings that Lens could not value or read, so nothing about them is certain */
  unread: boolean;
}

export interface Index {
  entries: Entry[];
  open: Open;
  companies: number;
  /** companies without a known stock symbol */
  withoutSymbol: number;
}

interface RawDetail {
  key: string;
  label: string;
  direct: boolean;
  share: number | null;
  value: number;
}
interface RawRow {
  key: string;
  label: string;
  share?: number | null;
  value?: number;
  category?: string;
  exclusion?: string;
  isins?: string[];
  symbols?: string[];
  wkns?: string[];
  details?: RawDetail[];
}
interface RawPosition {
  uuid: string;
  name: string;
  isin: string | null;
  symbol?: string | null;
  wkn?: string | null;
  value: number;
}
interface RawFund {
  name: string;
  identifiers?: Record<string, string>;
  share: number | null;
  value: number;
}

const OPEN = ['UNRESOLVED', 'UNGROUPED_EQUITY', 'UNVERIFIED_HOLDING'];
const listOf = (...values: (string | null | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))];
const isinIn = (text: string) => /ISIN[=:]([A-Z0-9]+)/.exec(text)?.[1];
const symbolIn = (text: string) => /eulerpool:symbol=([^,}]+)/.exec(text)?.[1];
const bySize = (a: { share: number }, b: { share: number }) => b.share - a.share;

/** The parts of one origin together: a company of two share classes sits in a fund twice. */
function together(parts: Part[]): Part[] {
  const out = new Map<string, Part>();
  for (const p of parts) {
    const key = `${p.direct}|${p.name}`;
    const known = out.get(key);
    if (known) {
      known.share += p.share;
      known.value += p.value;
    } else out.set(key, { ...p });
  }
  return [...out.values()].sort(bySize);
}

/** Everything the search looks through. */
export function indexOf(data: PageData, owned: Owned): Index {
  const rows = ((data.lookThrough.COMPANY as unknown as { rows: RawRow[] }).rows ?? []) as RawRow[];
  const raw = new Map(rows.map((r) => [r.key, r]));
  const more = data as unknown as { positions?: RawPosition[]; funds?: RawFund[] };
  const positions = more.positions ?? [];
  const funds = more.funds ?? [];
  const entries: Entry[] = [];
  const direct = new Set<string>();

  for (const c of owned.companies) {
    const row = raw.get(c.key);
    const own = c.contributions.filter((p) => p.direct).map((p) => p.origin);
    for (const name of own) direct.add(name);
    entries.push({
      key: c.key,
      kind: 'company',
      label: c.label,
      share: c.share,
      value: c.total,
      parts: together(c.contributions.map((p) => ({ name: p.origin, direct: p.direct, share: p.share, value: p.value }))),
      names: listOf(c.label, ...own),
      isins: row?.isins ?? listOf(isinIn(c.key)),
      symbols: row?.symbols ?? [],
      wkns: row?.wkns ?? []
    });
  }

  const heldNames = new Set<string>();
  const held = (kind: HitKind, name: string, value: number, share: number, ids: { isin?: string | null; symbol?: string | null; wkn?: string | null }) => {
    heldNames.add(name);
    entries.push({
      key: `held|${kind}|${ids.isin ?? name}`,
      kind,
      label: name,
      share,
      value,
      parts: [{ name, direct: true, share, value }],
      names: [name],
      isins: listOf(ids.isin),
      symbols: listOf(ids.symbol),
      wkns: listOf(ids.wkn)
    });
  };
  for (const f of funds) {
    const isin = f.identifiers?.ISIN;
    const p = positions.find((x) => (isin ? x.isin === isin : x.name === f.name)) ?? positions.find((x) => x.name === f.name);
    held('fund', f.name, f.value, f.share ?? 0, { isin: isin ?? p?.isin, symbol: p?.symbol, wkn: p?.wkn });
    if (p) heldNames.add(p.name);
  }
  for (const p of positions)
    if (!direct.has(p.name) && !heldNames.has(p.name)) held('other', p.name, p.value, p.value / owned.total, p);

  // what sits in the parts that are not companies: inside funds, and direct holdings the positions do not list
  const inside = new Map<string, Entry>();
  const openIn = new Map<string, number>();
  const nameOf = (key: string) => positions.find((p) => key.includes(`|${p.uuid}|`))?.name;
  for (const row of rows) {
    if (row.exclusion) {
      if (!heldNames.has(row.label) && !direct.has(row.label)) held('unvalued', row.label, 0, 0, {});
      continue;
    }
    if (!row.category || row.category === 'NET_CASH') continue;
    for (const d of row.details ?? []) {
      const origin = d.direct ? d.label : nameOf(d.key);
      if (OPEN.includes(row.category) && origin) openIn.set(origin, (openIn.get(origin) ?? 0) + (d.share ?? 0));
      if (d.direct) {
        if (!heldNames.has(d.label) && !direct.has(d.label)) held('other', d.label, d.value, d.share ?? 0, { isin: isinIn(d.key) });
        continue;
      }
      if (!d.label || heldNames.has(d.label)) continue;
      const ids = d.key.slice(d.key.lastIndexOf('|') + 1);
      const key = `inside|${isinIn(ids) ?? d.label}`;
      const part: Part = { name: origin ?? 'One of your funds', direct: false, share: d.share ?? 0, value: d.value };
      const known = inside.get(key);
      if (known) {
        known.parts = together([...known.parts, part]);
        known.share += part.share;
        known.value += part.value;
      } else
        inside.set(key, { key, kind: 'other', label: d.label, share: part.share, value: part.value, parts: [part], names: [d.label], isins: listOf(isinIn(ids)), symbols: listOf(symbolIn(ids)), wkns: [] });
    }
  }
  entries.push(...inside.values());

  const share = rows.reduce((a, r) => (r.category && OPEN.includes(r.category) ? a + Math.max(0, r.share ?? 0) : a), 0);
  const names = [...openIn].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  if (!names.length && share > 0) names.push(...owned.funds.filter((f) => !((f.lookedThrough ?? 0) >= 0.9995)).map((f) => f.name));
  const unsupported = (data.run as { unsupportedHoldingTypes?: string[] }).unsupportedHoldingTypes ?? [];
  return {
    entries,
    open: { share, names, unread: unsupported.length > 0 || rows.some((r) => r.exclusion) },
    companies: owned.companies.length,
    withoutSymbol: entries.filter((e) => e.kind === 'company' && !e.symbols.length).length
  };
}

/** Lower case without accents. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ß', 'ss');
/** Legal forms a person may add and the fund data may leave out. */
const FORMS = new Set(['ag', 'se', 'sa', 'nv', 'plc', 'inc', 'corp', 'ltd', 'co', 'spa', 'ab', 'asa', 'oyj', 'kgaa', 'gmbh', 'llc', 'group', 'holding', 'holdings']);
const split = (text: string) => plain(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** The words of a name, also with dots and apostrophes taken out: "L'Oréal N.V." has "loreal", "oreal" and "nv". */
const words = (text: string) => [...new Set([...split(text), ...split(text.replace(/[.'’]/g, ''))])];
const squeezed = (text: string) => plain(text).replace(/[^\p{L}\p{N}]+/gu, '');
const base = (symbol: string) => (symbol.lastIndexOf('.') > 0 ? symbol.slice(0, symbol.lastIndexOf('.')) : symbol);
const code = (text: string) => text.toLowerCase().replace(/\s+/g, '');

function inName(name: string, query: string): boolean {
  if (squeezed(name).startsWith(squeezed(query))) return true;
  const asked = split(query.replace(/[.'’]/g, ''));
  const telling = asked.filter((w) => !FORMS.has(w));
  const has = words(name);
  return (telling.length ? telling : asked).every((w) => has.some((n) => n.startsWith(w)));
}

/** The shortest text that searches names; one character finds a stock symbol only. */
export const SHORTEST = 2;
const SHORTEST_CODE = 4;

/** What the text finds: equal symbols, ISINs and WKNs first, then names, then the start of an ISIN or WKN; each by size. */
export function find(index: Index, text: string): Entry[] {
  const query = text.trim();
  if (!squeezed(query)) return [];
  const asked = code(query);
  const symbol = asked.replaceAll('-', '.');
  const rank = (e: Entry): number | null => {
    const codes = [...e.isins, ...e.wkns].map(code);
    if (codes.includes(asked)) return 0;
    if (e.symbols.map((s) => code(s).replaceAll('-', '.')).some((s) => s === symbol || base(s) === symbol || s === base(symbol))) return 0;
    if (asked.length < SHORTEST) return null;
    if (e.names.some((n) => inName(n, query))) return 1;
    return asked.length >= SHORTEST_CODE && codes.some((c) => c.startsWith(asked)) ? 2 : null;
  };
  return index.entries
    .map((entry) => ({ entry, rank: rank(entry) }))
    .filter((x): x is { entry: Entry; rank: number } => x.rank !== null)
    .sort((a, b) => a.rank - b.rank || b.entry.share - a.entry.share)
    .map((x) => x.entry);
}

/** Whether a text looks like a WKN: six characters with a digit. */
export const likeWkn = (text: string) => /^(?=.*\d)[a-z0-9]{6}$/i.test(text.trim());
