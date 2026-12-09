// A row of tabs that scrolls sideways when it does not fit (change fix-phone-overflow-and-tabs): the state of its
// previous and next buttons, and where a button or the open tab moves the row. Pure, so the browser parts stay thin.

/** One tab: its left edge and width inside the row's scrolled content. */
export interface Item {
  left: number;
  width: number;
}

/** The row's scroll position, visible width and content width. */
export interface Box {
  scrollLeft: number;
  clientWidth: number;
  scrollWidth: number;
}

/** Fractional scroll positions on zoomed or high-density screens stop just short of the end. */
const SLACK = 1;

/** Whether the row overflows, and whether it is at its start or its end. A button is disabled at its end. */
export function edges(box: Box): { overflow: boolean; atStart: boolean; atEnd: boolean } {
  const max = box.scrollWidth - box.clientWidth;
  return { overflow: max > SLACK, atStart: box.scrollLeft <= SLACK, atEnd: box.scrollLeft >= max - SLACK };
}

const clamp = (box: Box, x: number) => Math.round(Math.max(0, Math.min(box.scrollWidth - box.clientWidth, x)));

/** Where a button moves the row, about a page at a time. `fade` is the width each faded edge covers. */
export function step(items: Item[], box: Box, dir: 1 | -1, fade: number): number {
  const now = box.scrollLeft;
  const from = now + fade;
  const to = now + box.clientWidth - fade;
  // Each cut tab offers two stops: its start just after the left fade, and its end just before the right fade (which
  // matters for a tab wider than the row). Next takes the first stop ahead, previous the first stop behind.
  if (dir > 0) {
    const cut = items.filter((i) => i.left + i.width > to + SLACK);
    const next = cut.flatMap((i) => [i.left - fade, i.left + i.width - box.clientWidth + fade]).find((x) => x > now + SLACK);
    return clamp(box, next ?? box.scrollWidth);
  }
  const cut = items.filter((i) => i.left < from - SLACK);
  const prev = cut.reverse().flatMap((i) => [i.left + i.width - box.clientWidth + fade, i.left - fade]).find((x) => x < now - SLACK);
  return clamp(box, prev ?? 0);
}

/** Where the row moves so that one tab is fully visible, outside the fades; null when it already is. */
export function reveal(item: Item, box: Box, fade: number): number | null {
  const start = box.scrollLeft + (box.scrollLeft > SLACK ? fade : 0);
  const end = box.scrollLeft + box.clientWidth - fade;
  // a tab wider than the space between the fades starts after the left fade, so its first words read
  if (item.left < start || item.width > box.clientWidth - 2 * fade) {
    const to = clamp(box, item.left - fade);
    return Math.abs(to - box.scrollLeft) < 1 ? null : to;
  }
  if (item.left + item.width > end) return clamp(box, item.left + item.width - box.clientWidth + fade);
  return null;
}
