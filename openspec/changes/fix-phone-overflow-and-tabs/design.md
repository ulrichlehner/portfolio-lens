# Design

## Tab row
One helper (`scrollRow`) watches a scroll container with a scroll listener and a `ResizeObserver` and sets two flags,
`atStart` and `atEnd` (1 px tolerance for fractional scroll positions). The buttons use `disabled` from those flags;
the fade is a mask on the row whose edge widths come from the same flags, so fade and button never disagree. Not CSS
`::scroll-button()` or scroll-state queries: Safari does not support them yet, and the row must work on iPhones.

- Buttons: 36 px wide, 44 px high (touch target), chevron icon, `--ink` enabled, `--ink-3` at low opacity disabled. No
  new tokens. `aria-hidden` and `tabindex="-1"`: the links themselves are in the tab order and scroll into view on focus.
- Next moves to the first tab whose right edge is hidden (aligned to the start, minus the fade width); previous to the
  last tab whose left edge is hidden. `scroll-snap-type: x proximity`, `scroll-padding-inline` = fade width.
- On load and route change: `scrollIntoView({ inline: 'nearest', block: 'nearest', container: 'nearest' })` where
  supported; otherwise set `scrollLeft` directly so the page does not jump.
- Desktop (1040 px and up) keeps the centred tabs; the buttons only appear if they would still overflow.

The classic page gets the same behaviour in its view script, for `.sections` and `.tabs`.

## Overflow fixes
- Chart readout: the tall readout does not wrap (`flex-wrap: nowrap`), its name cell is a block so the ellipsis works.
- Hero scale: the marker layer is clipped sideways (`overflow-x: clip`), so its transform cannot widen the page.
- Row names: a shared `.clamp2` class (`-webkit-line-clamp: 2`, `overflow-wrap: anywhere`), with `title`.
- Axis labels: skip every other label when labels would be closer than their width.
