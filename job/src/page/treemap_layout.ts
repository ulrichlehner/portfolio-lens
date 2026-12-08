// Port of io.portfoliolens.page.TreemapLayout: a squarified treemap layout after Bruls, Huizing and van Wijk,
// "Squarified Treemaps" (2000), written for Portfolio Lens. Items are placed in descending weight; each item keeps its
// own tile however small, and the tiles of one level cover the given area completely.

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const rect = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });

export const area = (r: Rect): number => r.width * r.height;

export function inset(r: Rect, left: number, top: number, right: number, bottom: number): Rect {
  return rect(r.x + left, r.y + top, Math.max(0, r.width - left - right), Math.max(0, r.height - top - bottom));
}

export interface Tile<T> {
  readonly item: T;
  readonly rect: Rect;
}

/** A group tile with its header strip and the tiles of its members. */
export interface GroupTile<G, T> {
  readonly group: G;
  readonly rect: Rect;
  readonly header: boolean;
  readonly members: readonly Tile<T>[];
}

/** Height of the label strip of a group. */
export const GROUP_HEADER = 16;
/** Border inside a group around its members. */
export const GROUP_BORDER = 2;
/** Groups smaller than this get no header strip and no border. */
export const MINIMUM_GROUP_WIDTH = 60;
export const MINIMUM_GROUP_HEIGHT = 36;

/**
 * Lays out the items with a positive weight in descending weight over the area. The items matching `last` are placed
 * after all others whatever their weight, for example a tile that merges the smallest items.
 */
export function squarify<T>(
  items: readonly T[],
  weight: (item: T) => number,
  within: Rect,
  last: (item: T) => boolean = () => false,
): Tile<T>[] {
  // a stable sort, like Stream.sorted: the false values of `last` first, then the greatest weight first
  const sorted = items.filter((item) => weight(item) > 0).sort((a, b) => {
    const la = last(a);
    const lb = last(b);
    if (la !== lb) return la ? 1 : -1;
    const wa = weight(a);
    const wb = weight(b);
    return wb < wa ? -1 : wb > wa ? 1 : 0;
  });
  const result: Tile<T>[] = [];
  if (sorted.length === 0 || area(within) <= 0) return result;
  // a plain sum, so that the layout in the page script gives the same result
  let total = 0;
  for (const item of sorted) total += weight(item);
  const scale = area(within) / total;

  let remaining = within;
  const row: T[] = [];
  let rowArea = 0;
  let index = 0;
  while (index < sorted.length) {
    const item = sorted[index];
    const itemArea = weight(item) * scale;
    const side = Math.min(remaining.width, remaining.height);
    if (
      row.length === 0 ||
      worst(row, rowArea, weight, scale, side) >= worstWith(row, rowArea, itemArea, weight, scale, side)
    ) {
      row.push(item);
      rowArea += itemArea;
      index++;
    } else {
      remaining = place(row, rowArea, weight, scale, remaining, result, false);
      row.length = 0;
      rowArea = 0;
    }
  }
  if (row.length > 0) place(row, rowArea, weight, scale, remaining, result, true);
  return result;
}

/**
 * Two levels: groups first, then the members of each group inside it below a header strip. The group rectangle is
 * always covered by the group itself, so no area stays unpainted even where member tiles are too small to see.
 */
export function grouped<G, T>(
  groups: readonly G[],
  weight: (group: G) => number,
  members: (group: G) => readonly T[],
  memberWeight: (item: T) => number,
  within: Rect,
  last: (item: T) => boolean = () => false,
): GroupTile<G, T>[] {
  const result: GroupTile<G, T>[] = [];
  for (const tile of squarify(groups, weight, within)) {
    const r = tile.rect;
    const header = r.width >= MINIMUM_GROUP_WIDTH && r.height >= MINIMUM_GROUP_HEIGHT;
    const inner = header ? inset(r, GROUP_BORDER, GROUP_HEADER, GROUP_BORDER, GROUP_BORDER) : r;
    result.push({
      group: tile.item,
      rect: r,
      header,
      members: squarify(members(tile.item), memberWeight, inner, last),
    });
  }
  return result;
}

function worst<T>(
  row: readonly T[],
  rowArea: number,
  weight: (item: T) => number,
  scale: number,
  side: number,
): number {
  let max = 0;
  let min = Number.MAX_VALUE;
  for (const item of row) {
    const value = weight(item) * scale;
    max = Math.max(max, value);
    min = Math.min(min, value);
  }
  return ratio(rowArea, max, min, side);
}

function worstWith<T>(
  row: readonly T[],
  rowArea: number,
  added: number,
  weight: (item: T) => number,
  scale: number,
  side: number,
): number {
  let max = added;
  let min = added;
  for (const item of row) {
    const value = weight(item) * scale;
    max = Math.max(max, value);
    min = Math.min(min, value);
  }
  return ratio(rowArea + added, max, min, side);
}

/** The worst aspect ratio of a row with the given total, largest and smallest area. */
function ratio(sum: number, max: number, min: number, side: number): number {
  if (sum <= 0 || min <= 0 || side <= 0) return Number.MAX_VALUE;
  const sideSquared = side * side;
  const sumSquared = sum * sum;
  return Math.max(sideSquared * max / sumSquared, sumSquared / (sideSquared * min));
}

/**
 * Places a row along the shorter side of the remaining area and returns what is left. The last row takes the full
 * remaining area so rounding leaves no gap.
 */
function place<T>(
  row: readonly T[],
  rowArea: number,
  weight: (item: T) => number,
  scale: number,
  within: Rect,
  result: Tile<T>[],
  last: boolean,
): Rect {
  const horizontal = within.width >= within.height; // row stands along the left edge
  if (horizontal) {
    const width = last ? within.width : Math.min(within.width, rowArea / within.height);
    let y = within.y;
    for (let i = 0; i < row.length; i++) {
      const item = row[i];
      const height = i === row.length - 1 ? within.y + within.height - y : weight(item) * scale / width;
      result.push({ item, rect: rect(within.x, y, width, height) });
      y += height;
    }
    return rect(within.x + width, within.y, within.width - width, within.height);
  }
  const height = last ? within.height : Math.min(within.height, rowArea / within.width);
  let x = within.x;
  for (let i = 0; i < row.length; i++) {
    const item = row[i];
    const width = i === row.length - 1 ? within.x + within.width - x : weight(item) * scale / height;
    result.push({ item, rect: rect(x, within.y, width, height) });
    x += width;
  }
  return rect(within.x, within.y + height, within.width, within.height - height);
}
