import { describe, expect, it } from 'vitest';
import { long, shown } from '../../src/lib/lists';

describe('long lists', () => {
  it('show ten rows of a list longer than twelve, all when open', () => {
    expect(shown(150, false)).toBe(10);
    expect(shown(150, true)).toBe(150);
    expect(long(150)).toBe(true);
  });
  it('show every row of a list of twelve or fewer', () => {
    expect(shown(12, false)).toBe(12);
    expect(long(12)).toBe(false);
  });
});
