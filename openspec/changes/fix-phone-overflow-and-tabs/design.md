# Design

## Tab row
One helper (`scrollRow`) watches a scroll container with a scroll listener and a `ResizeObserver` and sets two flags,
`atStart` and `atEnd` (1 px tolerance for fractional scroll positions). The buttons use `disabled` from those flags;
the fade is a mask on the row whose edge widths come from the same flags, so fade and button never disagree. Not CSS
`::scroll-button()` or scroll-state queries: Safari does not support them yet, and the row must work on iPhones.

- Buttons: 32 px wide, 44 px high (touch target), chevron icon, `--ink` enabled, `--ink-3` at low opacity disabled. No
  new tokens. `aria-hidden` and `tabindex="-1"`: the links themselves are in the tab order and scroll into view on focus.
- Next moves to the first tab whose right edge is hidden (aligned to the start, after the fade); previous to the last
  tab whose left edge is hidden. A tab wider than the row also offers its end as a stop. No scroll snapping: snap
  points pulled the row back from the button targets, so the end was never reached. `scroll-padding-inline` = fade.
- On load, route change, font load and when the buttons come or go: `scrollTo` on the row only (never
  `scrollIntoView`, which can move the page). A tab wider than the space between the fades starts after the left fade.
- Desktop (1040 px and up) keeps the centred tabs; the buttons only appear if they would still overflow.

## Overflow fixes
- Chart readout: the tall readout does not wrap (`flex-wrap: nowrap`), its name cell is a block so the ellipsis works.
- Hero scale: the marker layer is clipped sideways (`overflow-x: clip`), so its transform cannot widen the page.
- Row names: a shared `.clamp2` class (`-webkit-line-clamp: 2`, `overflow-wrap: anywhere`), with `title`.
- Axis labels: the quarter labels thin out below 56 px per bar; the holdings axis uses short amounts ("+€50k") on
  phones; the gap drivers show whole euros from €10,000.
- Axe: `skip-link` is off in the page checks. Axe takes every same-page link scrolled out to the left for a skip link;
  the view tabs are hash-route links, and the page has no skip link.
