import { describe, expect, it } from 'vitest';
import { squarify } from '../../src/lib/treemap';
import { tree, neighbour, type Owned, type Company, type Group } from '../../src/lib/own';

const area = (r: { w: number; h: number }) => r.w * r.h;

describe('squarify', () => {
  it('gives every item an area proportional to its value and covers the frame', () => {
    const values = [50, 20, 12, 8, 5, 3, 1.5, 0.5];
    const placed = squarify(values, (v) => v, { x: 0, y: 0, w: 600, h: 400 });
    const total = values.reduce((a, b) => a + b, 0);
    for (const p of placed) expect(area(p.rect)).toBeCloseTo((p.item / total) * 600 * 400, 6);
    expect(placed.reduce((a, p) => a + area(p.rect), 0)).toBeCloseTo(600 * 400, 6);
    for (const p of placed) {
      expect(p.rect.x).toBeGreaterThanOrEqual(-1e-9);
      expect(p.rect.y).toBeGreaterThanOrEqual(-1e-9);
      expect(p.rect.x + p.rect.w).toBeLessThanOrEqual(600 + 1e-9);
      expect(p.rect.y + p.rect.h).toBeLessThanOrEqual(400 + 1e-9);
    }
  });

  it('leaves out items without value', () => {
    expect(squarify([3, 0, 1], (v) => v, { x: 0, y: 0, w: 10, h: 10 })).toHaveLength(2);
  });
});

// invented companies in invented groups: weights fall off like in a broad index
function invented(n: number): Owned {
  const raw = Array.from({ length: n }, (_, i) => 1 / Math.pow(i + 4, 1.1));
  const sum = raw.reduce((a, b) => a + b, 0) / 0.95;
  const groups: Group[] = Array.from({ length: 8 }, (_, g) => ({ key: `group:sector:${g}`, label: `Sector ${g}`, share: 0, companies: [] }));
  const companies: Company[] = raw.map((w, i) => ({
    key: `C${i}`, label: `Company ${i}`, share: w / sum, total: w / sum, direct: i === 0 ? w / sum / 2 : 0,
    contributions: [], benchmarkShare: null, sector: null, country: null
  }));
  companies.forEach((c, i) => {
    const g = groups[i % 8];
    g.companies.push(c);
    g.share += c.share;
    c.sector = g;
  });
  return {
    currency: 'EUR', total: 1, companies, sectors: groups, countries: groups, funds: [],
    others: [{ kind: 'CASH_OR_OTHER', key: 'CATEGORY|CASH_OR_OTHER', share: 0.05, value: 0.05 }],
    companiesShare: 0.95, directShare: 0, directCount: 1, benchmarkMix: null
  };
}

describe('tree', () => {
  const frame = { w: 1000, h: 560 };

  it('keeps box areas proportional to shares and covers the frame', () => {
    const t = tree(invented(300), 'sector', frame, 0.0012);
    expect(t.boxes.reduce((a, b) => a + area(b.rect), 0)).toBeCloseTo(frame.w * frame.h, 3);
    for (const b of t.boxes) expect(area(b.rect)).toBeCloseTo(b.share * frame.w * frame.h, 3);
  });

  it('merges the small companies of a group into one box placed last', () => {
    const t = tree(invented(300), 'sector', frame, 0.0012);
    const rest = t.boxes.filter((b) => b.kind === 'rest');
    expect(rest.length).toBeGreaterThan(0);
    for (const r of rest) expect(r.members!.length).toBeGreaterThan(1);
    const counted = t.boxes.filter((b) => b.kind === 'company').length + rest.reduce((a, r) => a + r.members!.length, 0);
    expect(counted).toBe(300);
  });

  it('shows the direct part of a company', () => {
    const t = tree(invented(50), 'sector', frame, 0.0012);
    expect(t.boxes.find((b) => b.key === 'C0')!.directFraction).toBeCloseTo(0.5);
  });

  it('shows one group alone when zoomed', () => {
    const t = tree(invented(300), 'sector', frame, 0.0012, 'group:sector:1');
    expect(t.groups).toHaveLength(1);
    expect(t.boxes.every((b) => b.group?.key === 'group:sector:1')).toBe(true);
    expect(t.boxes.reduce((a, b) => a + area(b.rect), 0)).toBeCloseTo(frame.w * frame.h, 3);
  });

  it('lays out thousands of companies quickly', () => {
    const o = invented(4000);
    const start = performance.now();
    const t = tree(o, 'sector', frame, 0.0012);
    expect(performance.now() - start).toBeLessThan(150);
    expect(t.boxes.length).toBeLessThan(500);
  });

  it('finds the neighbour to the right', () => {
    const t = tree(invented(50), 'sector', frame, 0.0012);
    const left = t.boxes.reduce((a, b) => (b.rect.x < a.rect.x ? b : a));
    const right = neighbour(t.boxes, left, 1, 0);
    expect(right).not.toBeNull();
    expect(right!.rect.x).toBeGreaterThan(left.rect.x);
  });
});
