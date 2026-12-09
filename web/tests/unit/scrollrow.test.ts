import { describe, expect, it } from 'vitest';
import { edges, reveal, step, type Item } from '../../src/lib/scrollrow';

// five tabs of 100 px with no gap, in a row 250 px wide: content 500 px, so the row scrolls 0 to 250
const items: Item[] = [0, 100, 200, 300, 400].map((left) => ({ left, width: 100 }));
const box = (scrollLeft: number) => ({ scrollLeft, clientWidth: 250, scrollWidth: 500 });

describe('scroll row', () => {
  it('disables previous at the start and next at the end', () => {
    expect(edges(box(0))).toEqual({ overflow: true, atStart: true, atEnd: false });
    expect(edges(box(120))).toEqual({ overflow: true, atStart: false, atEnd: false });
    expect(edges(box(249.6))).toEqual({ overflow: true, atStart: false, atEnd: true });
  });
  it('shows no buttons when the tabs fit', () => {
    expect(edges({ scrollLeft: 0, clientWidth: 500, scrollWidth: 500 }).overflow).toBe(false);
  });
  it('moves next to the first cut tab, and stops at the end', () => {
    expect(step(items, box(0), 1, 24)).toBe(176);
    expect(step(items, box(176), 1, 24)).toBe(250);
    expect(step(items, box(250), 1, 24)).toBe(250);
  });
  it('moves previous to the last cut tab, and stops at the start', () => {
    expect(step(items, box(250), -1, 24)).toBe(74);
    expect(step(items, box(74), -1, 24)).toBe(0);
    expect(step(items, box(0), -1, 24)).toBe(0);
  });
  it('always moves at least one pixel while not at an end', () => {
    // a tab wider than the row: next must still move on
    const wide = [{ left: 0, width: 600 }, { left: 600, width: 100 }];
    const b = { scrollLeft: 10, clientWidth: 250, scrollWidth: 700 };
    expect(step(wide, b, 1, 24)).toBeGreaterThan(10);
    expect(step(wide, b, -1, 24)).toBeLessThan(10);
  });
  it('reveals the open tab only when it is hidden or under a fade', () => {
    expect(reveal(items[0], box(0), 24)).toBeNull();
    expect(reveal(items[4], box(0), 24)).toBe(250);
    expect(reveal(items[2], box(0), 24)).toBe(74);
    expect(reveal(items[0], box(250), 24)).toBe(0);
  });
  it('starts a tab wider than the space between the fades after the left fade', () => {
    const wide = { left: 300, width: 230 };
    expect(reveal(wide, { scrollLeft: 0, clientWidth: 250, scrollWidth: 800 }, 24)).toBe(276);
    expect(reveal(wide, { scrollLeft: 276, clientWidth: 250, scrollWidth: 800 }, 24)).toBeNull();
  });
});
