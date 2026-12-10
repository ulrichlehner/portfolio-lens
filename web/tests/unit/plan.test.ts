import { describe, expect, it } from 'vitest';
import type { PageData } from '../../src/lib/data';
import { advise, nearest, splitNewMoney, type Inputs } from '../../src/lib/actions';
import { copyPlan, defaultPlan, freeName, holdingsOf, loadPlans, notInPlan, parsePlanFile, planFileText, problems, savePlans, valuesOf, type GroupNode, type HoldingNode, type Plan, type PlanFile } from '../../src/lib/plan';
import type { TryHolding } from '../../src/lib/trade';
import type { Owned, Company } from '../../src/lib/own';

// Synthetic core-satellite portfolio: a world fund, an emerging markets fund, a theme fund and a single share.
const h = (uuid: string, name: string, kind: string, value: number): TryHolding => ({ uuid, name, kind, value });
const leaf = (uuid: string, name: string, extra: Partial<HoldingNode> = {}): HoldingNode => ({ kind: 'holding', id: uuid, uuid, name, ...extra });
const group = (id: string, target: number | undefined, children: GroupNode['children'], extra: Partial<GroupNode> = {}): GroupNode => ({ kind: 'group', id, name: id, target, children, ...extra });
const plan = (root: GroupNode, extra: Partial<Plan> = {}): Plan => ({ name: 'Test', root, limits: { company: 1, business: 1, smallest: 0 }, monthly: 0, horizon: 12, newMoneyFirst: false, smallTaxCap: 50, ...extra });
const inputs = (holdings: TryHolding[], extra: Partial<Inputs> = {}): Inputs => ({ holdings, cash: 0, owned: null, taxOf: () => 0, exits: [], ...extra });

const coreSatellite = (base = 0.8) =>
  group('root', undefined, [
    group('Base', base, [group('World', 0.8, [leaf('w', 'World Fund')]), group('Emerging markets', 0.2, [leaf('e', 'EM Fund')])]),
    group('Satellite', 1 - base, [leaf('t', 'Theme Fund'), leaf('c', 'Chip Co')])
  ]);

describe('the plan tree', () => {
  it('adds up the values of each group', () => {
    const v = valuesOf(coreSatellite(), (u) => ({ w: 64, e: 16, t: 10, c: 10 })[u] ?? 0);
    expect(v.get('Base')).toBe(80);
    expect(v.get('Satellite')).toBe(20);
    expect(v.get('root')).toBe(100);
  });

  it('names a group whose targets do not add up to 100%', () => {
    const root = group('root', undefined, [group('A', 0.7, []), group('B', 0.2, [])]);
    expect(problems(root)).toEqual([{ id: 'root', name: 'root', sum: expect.closeTo(0.9, 5) }]);
    expect(problems(coreSatellite())).toEqual([]);
  });

  it('lists holdings that no node names', () => {
    const p = plan(coreSatellite());
    expect(notInPlan(p, [h('w', 'World Fund', 'FUND', 1), h('x', 'Other', 'SHARE', 2)]).map((x) => x.uuid)).toEqual(['x']);
  });
});

describe('the steps of a plan', () => {
  it('brings a satellite above its band back to its target, and says why', () => {
    // Satellite is 31% of 100,000, the plan says 20% ± 5
    const holdings = [h('w', 'World Fund', 'FUND', 55_200), h('e', 'EM Fund', 'FUND', 13_800), h('t', 'Theme Fund', 'FUND', 15_500), h('c', 'Chip Co', 'SHARE', 15_500)];
    const advice = advise(plan(coreSatellite()), inputs(holdings));
    const sells = advice.steps.filter((s) => s.side === 'sell');
    const buys = advice.steps.filter((s) => s.side === 'buy');
    expect(sells.map((s) => s.uuid).sort()).toEqual(['c', 't']);
    expect(sells.reduce((a, s) => a + s.amount, 0)).toBe(11_000);
    expect(buys.reduce((a, s) => a + s.amount, 0)).toBe(11_000);
    expect(sells[0].reasons[0].text).toBe('Satellite is 31% of your money, your plan says 20% ± 5 pp');
    expect(advice.next).toBeNull();
  });

  it('proposes nothing within the band and names the next trigger', () => {
    const holdings = [h('w', 'World Fund', 'FUND', 61_600), h('e', 'EM Fund', 'FUND', 15_400), h('t', 'Theme Fund', 'FUND', 11_500), h('c', 'Chip Co', 'SHARE', 11_500)];
    const advice = advise(plan(coreSatellite()), inputs(holdings));
    expect(advice.steps).toEqual([]);
    expect(advice.next).toMatchObject({ name: 'Satellite', edge: expect.closeTo(0.25, 5), direction: 'above' });
  });

  it('moves money only inside the base when emerging markets slipped there', () => {
    // Base is 80%, emerging markets 10% of Base: World 72,000, EM 8,000
    const holdings = [h('w', 'World Fund', 'FUND', 72_000), h('e', 'EM Fund', 'FUND', 8_000), h('t', 'Theme Fund', 'FUND', 10_000), h('c', 'Chip Co', 'SHARE', 10_000)];
    const advice = advise(plan(coreSatellite()), inputs(holdings));
    expect(advice.steps.map((s) => [s.uuid, s.side, s.amount])).toEqual([
      ['w', 'sell', 8_000],
      ['e', 'buy', 8_000]
    ]);
    expect(advice.steps[0].reasons[0].text).toBe('Emerging markets is 10% of Base, your plan says 20% ± 5 pp');
  });

  it('sells a group above its maximum in proportion to its holdings, and keeps the money in the group above', () => {
    const root = group('root', undefined, [group('Base', 0.8, [leaf('w', 'World Fund')]), group('Satellite', 0.2, [group('Themes', undefined, [leaf('t1', 'Theme One'), leaf('t2', 'Theme Two')], { max: 0.08 }), leaf('c', 'Chip Co')], { band: 0.5 })]);
    const holdings = [h('w', 'World Fund', 'FUND', 80_000), h('t1', 'Theme One', 'FUND', 5_500), h('t2', 'Theme Two', 'FUND', 5_500), h('c', 'Chip Co', 'SHARE', 9_000)];
    const advice = advise(plan(root), inputs(holdings));
    const sold = Object.fromEntries(advice.steps.filter((s) => s.side === 'sell').map((s) => [s.uuid, s.amount]));
    expect(sold).toEqual({ t1: 1_500, t2: 1_500 });
    expect(advice.steps.find((s) => s.uuid === 'c')).toMatchObject({ side: 'buy', amount: 3_000 });
    expect(advice.steps.find((s) => s.uuid === 'w')).toBeUndefined();
    expect(advice.steps[0].reasons[0].text).toBe('Themes is 11% of your money, your plan allows at most 8%');
  });

  it('puts new money in before it sells, when the monthly amount closes the gap within the horizon', () => {
    // Base is 77% of 20,000, 3,000 short of what keeps it at 80% without a sale; 500 a month for 12 months covers it
    const holdings = [h('w', 'World Fund', 'FUND', 12_320), h('e', 'EM Fund', 'FUND', 3_080), h('t', 'Theme Fund', 'FUND', 2_300), h('c', 'Chip Co', 'SHARE', 2_300)];
    const root = group('root', undefined, [
      group('Base', 0.8, [group('World', 0.8, [leaf('w', 'World Fund')]), group('Emerging markets', 0.2, [leaf('e', 'EM Fund')])], { band: 0.02 }),
      group('Satellite', 0.2, [leaf('t', 'Theme Fund'), leaf('c', 'Chip Co')], { band: 0.02 })
    ]);
    const advice = advise(plan(root, { newMoneyFirst: true, monthly: 500, horizon: 12 }), inputs(holdings));
    expect(advice.steps).toEqual([]);
    expect(advice.newMoney?.amount).toBe(500);
    expect(Object.fromEntries(advice.newMoney!.split.map((s) => [s.uuid, s.amount]))).toEqual({ w: 400, e: 100 });
    // without the monthly amount the same gap needs a sale
    expect(advise(plan(root, { newMoneyFirst: true, monthly: 0 }), inputs(holdings)).steps.some((s) => s.side === 'sell')).toBe(true);
  });

  it('sells the holding that adds most to a company above the limit, a direct holding first', () => {
    const company: Company = { key: 'k', label: 'Chip Co', share: 0.07, total: 7_000, direct: 3_000, contributions: [{ origin: 'Chip Co', direct: true, share: 0.03, value: 3_000 }, { origin: 'World Fund', direct: false, share: 0.04, value: 4_000 }], benchmarkShare: null, sector: null, country: null } as unknown as Company;
    const owned = { total: 100_000, companies: [company], sectors: [] } as unknown as Owned;
    const root = group('root', undefined, [group('Base', 0.8, [leaf('w', 'World Fund')], { band: 0.5 }), group('Satellite', 0.2, [leaf('c', 'Chip Co')], { band: 0.5 })]);
    const holdings = [h('w', 'World Fund', 'FUND', 97_000), h('c', 'Chip Co', 'SHARE', 3_000)];
    const advice = advise(plan(root, { limits: { company: 0.05, business: 1, smallest: 0 } }), inputs(holdings, { owned }));
    expect(advice.steps[0]).toMatchObject({ uuid: 'c', side: 'sell', amount: 2_000 });
    expect(advice.steps[0].reasons[0].text).toBe('Chip Co is 7% of your money through all funds and directly, your plan allows at most 5%');
  });

  it('sells a small position into the plan only when its tax stays under the cap', () => {
    const root = group('root', undefined, [group('Base', 1, [leaf('w', 'World Fund'), leaf('s', 'Tiny Co')])]);
    const holdings = [h('w', 'World Fund', 'FUND', 99_700), h('s', 'Tiny Co', 'SHARE', 300)];
    const limits = { company: 1, business: 1, smallest: 0.005 };
    expect(advise(plan(root, { limits }), inputs(holdings, { taxOf: () => 10 })).steps[0]).toMatchObject({ uuid: 's', side: 'sell', amount: 300 });
    expect(advise(plan(root, { limits }), inputs(holdings, { taxOf: () => 80 })).steps).toEqual([]);
  });

  it('applies the sell steps of exit rules first', () => {
    const holdings = [h('w', 'World Fund', 'FUND', 61_600), h('e', 'EM Fund', 'FUND', 15_400), h('t', 'Theme Fund', 'FUND', 11_500), h('c', 'Chip Co', 'SHARE', 11_500)];
    const exit = { uuid: 'c', name: 'Chip Co', side: 'sell' as const, amount: 11_500, reasons: [{ rule: 'exit' as const, text: 'stop hit' }] };
    const advice = advise(plan(coreSatellite()), inputs(holdings, { exits: [exit] }));
    expect(advice.steps.find((s) => s.uuid === 'c')).toMatchObject({ side: 'sell', amount: 11_500 });
  });
});

describe('new money', () => {
  it('splits by the targets when no band needs it, one holding per group without targets', () => {
    const holdings = [h('w', 'World Fund', 'FUND', 64_000), h('e', 'EM Fund', 'FUND', 16_000), h('t', 'Theme Fund', 'FUND', 10_000), h('c', 'Chip Co', 'SHARE', 10_000)];
    const split = splitNewMoney(plan(coreSatellite()), holdings, 1_000);
    expect(Object.fromEntries(split.split.map((s) => [s.uuid, s.amount]))).toEqual({ w: 640, e: 160, t: 200 });
  });
});

describe('the next trigger', () => {
  it('is null for a plan without targets', () => {
    expect(nearest(plan(group('root', undefined, [leaf('w', 'World Fund')])), () => 1)).toBeNull();
  });
});

describe('plans kept in the browser', () => {
  const data = {
    performance: { results: [{ period: { kind: 'SINCE_FIRST_TRADE' }, instruments: [
      { kind: 'FUND', performance: { uuid: 'w', name: 'World Fund', valuation: { closingValue: 75_000, openingValue: 0 }, timeWeighted: null } },
      { kind: 'SHARE', performance: { uuid: 'c', name: 'Chip Co', valuation: { closingValue: 25_000, openingValue: 0 }, timeWeighted: null } }
    ] }] },
    strategy: { bets: { rows: [{ core: true, members: [{ name: 'World Fund' }] }, { core: false, members: [{ name: 'Chip Co' }] }] } }
  } as unknown as PageData;

  it('starts with the core and the bets at today\'s shares, so nothing is due', () => {
    const p = defaultPlan(data);
    expect(p.root.children.map((g) => [g.name, (g as GroupNode).target])).toEqual([['Core', 0.75], ['Bets', 0.25]]);
    expect(holdingsOf(p.root).map((x) => x.uuid)).toEqual(['w', 'c']);
    expect(advise(p, inputs([h('w', 'World Fund', 'FUND', 75_000), h('c', 'Chip Co', 'SHARE', 25_000)])).steps).toEqual([]);
  });

  it('reads back what it saved, and falls back to the default for anything else', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const file = loadPlans(data, storage);
    expect(file.plans).toHaveLength(1);
    const second = copyPlan(file.plans[0], freeName(file, file.plans[0].name));
    expect(second.name).toBe('As today 2');
    const next: PlanFile = { ...file, plans: [...file.plans, second], active: second.name };
    savePlans(next, storage);
    expect(loadPlans(data, storage).active).toBe('As today 2');
    store.set('lens-plan', '{"version":2}');
    expect(loadPlans(data, storage).plans[0].name).toBe('As today');
  });

  it('parses a saved file and refuses a broken one', () => {
    const file: PlanFile = { version: 1, active: 'Test', plans: [plan(coreSatellite())] };
    expect(parsePlanFile(planFileText(file))).toEqual(file);
    expect(parsePlanFile('nope')).toBeNull();
    const bad = { ...file, plans: [{ ...file.plans[0], root: { kind: 'group', id: 'r', name: 'r', target: 2, children: [] } }] };
    expect(parsePlanFile(JSON.stringify(bad))).toBeNull();
  });
});
