# Design

## Context

- Cards (`.perf-block`, `.review-group`, `.lead`, the Funds and Data quality cards) have `padding: var(--sp-3)`
  (16 px).
- Table cells have `padding: 4px 8px`. Disclosure summaries in cells have `padding-left: 16px` with the chevron at
  `left: 2px`. The status lists use the same rule.
- Lists use the browser's bullets with `padding-left: 18px`, and Review summaries have `padding: 6px 4px`.
- Text colours: `--fg` and `--muted` (`#5d646b` light, `#a1a8af` dark). Meta lines (`.status-line`, `footer`,
  `.table-unit`, `.meta`) use `--muted`.
- The measurement in the proposal was taken with a script in the browser pane that compares the left edge of the
  first text of each block with the card's content box.

## Goals / Non-Goals

**Goals:** text on one line per card, chevrons and markers outside it, three readable emphasis levels, and a
guide that later changes follow.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. The guide is a spec

The guide is `openspec/specs/page-design/spec.md`, written through this change. Requirements are rules a reviewer
or a test can check. `AGENTS.md` "Page design" points to it and keeps only the short list it has today. The header
comment of `Style.java` names the tokens and blocks and refers to the guide, instead of restating rules.

- **Why:** the project keeps its knowledge in `AGENTS.md` and `openspec/`, and specs are what changes are checked
  against.

### D2. Tables inside cards lose their outer padding

`.perf-block table th:first-child, td:first-child { padding-left: 0 }` and the same for `:last-child` on the
right. Cells keep 8 px towards each other. The same rule applies to the Funds table, the Breakdown table pane, the
coverage legend and the period rows. Lists inside cards get `padding-left: 0` and `list-style: none`, or keep
their marker with `list-style-position: outside` and a margin of 0, so the marker sits in the gutter.

### D3. Chevrons in the gutter

A summary at the start of a row keeps `padding-left: 0`. Its chevron is positioned at `left: -14px`, inside the
card's 16 px padding. A table cell that holds such a summary gets `overflow: visible`, so the chevron is not cut.
The hover background of the row extends into the gutter with a negative inline margin of the row background
(`box-shadow` with the `--hover` colour), so the clickable area still includes the chevron. Review rows keep their
chevron in the last grid column, which ends at the right content edge.

- **Alternative:** move every chevron to the right end, like Review rows. Rejected for tables: the right end holds
  figures, and a chevron next to the name tells which row opens.

### D4. `--faint`

`--faint: #6d747a` light and `#858c93` dark:
- Light, on `--bg` and `--panel`: 4.58:1 and 4.74:1.
- Dark, on `--bg` and `--panel`: 5.24:1 and 4.76:1.

Both stay visibly fainter than `--muted`, which reaches 5.79:1 light and 6.74:1 dark on a card. The first light
value, `#737a81`, reached only 4.2:1 in the test of task 1.2 and was replaced.

The faint level is used for:
- `.table-unit`, `.status-line`, `.status-explanation`
- `footer`, `.meta`, `.perf-range`
- `.axis`, `.chart-note`

Labels (`dt`, `th`, `.tile .l`) and context lines (`small`, `.vs`, `.n[data-sub]::after`) stay `--muted`.

### D5. Checks

`StyleTest`:
- the alignment rules (outer cell padding 0 in cards, no list indent)
- the gutter chevron (`left:-14px`) and `overflow:visible` on the cell
- the `--faint` token in both themes and its contrast, computed from the hex values with the WCAG formula
- the faint elements

The alignment line itself needs layout, so task 3.1 runs the measurement script in the browser for every view.
The result is recorded in the verification notes: every block at offset 0, except legend samples, which start at
0 with their text after the sample.

## Risks / Trade-offs

- [A chevron in a 14 px gutter next to a card edge on narrow screens] → cards keep 16 px padding at every width.
  Below 700 px the check is repeated.
- [Hover backgrounds reaching into the gutter] → done with a box-shadow, which adds no element and does not move
  layout.
- [Older tests match removed rules] → they are updated in the same tasks.

## Migration Plan

None. The page is regenerated on every run.

## Verification notes

- `scripts/dev.sh test` passes with 709 tests. `StyleTest` computes the contrast of the three text levels on both
  surfaces in both themes, and checks the alignment and gutter rules.
- The measurement script ran on the real page for Overview, Performance, Signals, Funds and Data quality:
  - At 1440 × 1000, light: every heading, unit line, table header, first cell, group label, list item, Review row
    subject and status line starts on its card's content edge, and every right-aligned last header ends on the
    other edge.
  - At 800 × 900, dark: 68 blocks checked, all within 1 px of the line, and the page does not scroll sideways.
- Found in the browser and fixed: a table's scroll container clipped the chevrons in the gutter. In a card it now
  reaches into the card's padding (`.perf-block .perf-scroll`).
- Found by the contrast test and fixed: the first light `--faint` value reached only 4.2:1 (D4).
- The Breakdown table keeps its chevron inline. It sits in the second column, after the rank, so the gutter rule
  for first cells does not apply.
