// Squarified treemap layout after Bruls, Huizing and van Wijk, "Squarified Treemaps" (2000), written for the new page.
// Items are laid out in descending value; the rectangles of one level cover the given area completely.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Placed<T> {
  item: T;
  rect: Rect;
}

const worst = (areas: number[], side: number) => {
  const sum = areas.reduce((a, b) => a + b, 0);
  const max = Math.max(...areas);
  const min = Math.min(...areas);
  return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
};

/** Lays out the items in the rectangle, areas proportional to value(item). Items without value get no rectangle. */
export function squarify<T>(items: T[], value: (item: T) => number, rect: Rect): Placed<T>[] {
  const list = items.filter((i) => value(i) > 0).sort((a, b) => value(b) - value(a));
  const total = list.reduce((a, i) => a + value(i), 0);
  const out: Placed<T>[] = [];
  if (!total || rect.w <= 0 || rect.h <= 0) return out;
  const scale = (rect.w * rect.h) / total;
  let { x, y, w, h } = rect;
  let rest = list.map((item) => ({ item, area: value(item) * scale }));
  while (rest.length) {
    const side = Math.min(w, h);
    const row: typeof rest = [];
    let best = Infinity;
    for (const next of rest) {
      const score = worst([...row.map((r) => r.area), next.area], side);
      if (row.length && score > best) break;
      row.push(next);
      best = score;
    }
    rest = rest.slice(row.length);
    const sum = row.reduce((a, r) => a + r.area, 0);
    // the last row takes what is left exactly, so rounding leaves no gap
    const thick = rest.length ? sum / side : w >= h ? w : h;
    let offset = 0;
    row.forEach((r, i) => {
      const last = i === row.length - 1;
      if (w >= h) {
        const len = last ? h - offset : r.area / thick;
        out.push({ item: r.item, rect: { x, y: y + offset, w: thick, h: len } });
        offset += len;
      } else {
        const len = last ? w - offset : r.area / thick;
        out.push({ item: r.item, rect: { x: x + offset, y, w: len, h: thick } });
        offset += len;
      }
    });
    if (w >= h) {
      x += thick;
      w -= thick;
    } else {
      y += thick;
      h -= thick;
    }
  }
  return out;
}
