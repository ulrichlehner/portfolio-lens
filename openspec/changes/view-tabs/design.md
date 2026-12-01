# Design

## Context

- The view tabs are `nav.sections > a[data-view]`. Each is a flex item with `padding:0 10px`, a `--line`
  background when selected or hovered, and a 2 px bottom border in `--accent` when selected. The signal count is
  `span.count`, grey text.
- The period, sub-view and chart tabs are `.tabs button` with `padding:5px 12px`. Their selected tab switches to
  weight 600, which makes it wider.
- The view names come from `Views.ALL` (`Texts.ReviewHeading`, the literal "Exposure"). The grouping heading comes
  from `PageWriter.heading(Grouping)` ("Exposure by …"). `ViewScript.retitle` builds the page title from the tab
  text, and from the heading on the Exposure view.

## Goals / Non-Goals

**Goals:** clearer names, tab text aligned with the content, no tab movement, and a badge that reads as a count.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. Names only, ids stay

`Views.ALL` gets the headings "Signals" and "Breakdown", and `heading(Grouping)` becomes "Breakdown by …". The
section ids, `data-view` values and address values stay `review` and `exposure`. `retitle` keeps working: it reads
the tab's first text node, and the heading on the `exposure` view.

### D2. One tab block in `Style`

A shared rule for `.sections a` and `.tabs button`:
- no horizontal padding; the gap between tabs is `--sp-4`
- a 2 px transparent bottom border that turns `--accent` when selected
- text colour `--muted`, and `--fg` on hover and when selected
- one weight for every state

The row starts at the content edge, so the first tab's text lines up with the heading below. The focus ring keeps
its outline with an offset, so it stays visible without padding.

- **Why:** a background pill needs padding, and padding moves the text away from the edge. The underline alone
  marks the selection.

### D3. Badge

`span.count` becomes a badge:
- `min-width:18px`, `height:18px`, `padding:0 5px`, `border-radius:var(--r-pill)`
- background `--accent`, text colour `--on-accent`, `--fs-s` at weight 600, tabular figures
- raised by 6 px next to the name

`--on-accent` is a new token, `#ffffff` light and `#15181b` dark, because the dark accent is light. Without
signals the server writes no badge. It is one element, as the count is today.

## Risks / Trade-offs

- [Requirements in other specs still say "Review view" and "Exposure view"] → "Views" records the mapping, and they
  are renamed when they next change.
- [Tabs without padding have smaller hit areas] → the tab keeps the control height (`--ctl-h`) and the gap, and the
  hit area is the text plus the underline row. This is enough for a mouse and close to the 24 px target size on
  touch.

## Migration Plan

None. The page is regenerated on every run, and saved addresses keep their ids.

## Verification notes

- `scripts/dev.sh test` passes with 699 tests.
- Real page in the browser:
  - At 1440 × 900 the first view tab and the first period tab start at 16 px, the left edge of the view heading.
  - Selecting another view or period moves no tab and changes no tab's width.
  - The Signals tab shows the count as a badge, and the title reads "Portfolio Lens · Signals".
  - The old address `#exposure` opens the Breakdown view, titled "Portfolio Lens · Breakdown by Company".
  - In dark mode the badge uses the dark accent with dark text.
  - At 800 px all six tabs fit on one line.
- Found while testing: the style test forbids literal radii in the tab rules, so the tab rule sets no
  `border-radius`.
