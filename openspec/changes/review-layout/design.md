# Design

## Context

`page-graphics` drew the Review charts as background layers on one `span.sc` per row and kept every row at four
elements (`details.signal` > `summary` > `span.n`, `span.sc`, the short value as text). Each kind is a block with
a heading, a `details.rule` and a prose chart key. The charts of a kind share a scale (its D4), but the scale is not
shown. The large portfolio test with every kind firing measures 29,698 of 30,000 elements and 2.87 MB of 3 MB with
391 signals.

Expandable elements use three looks: the browser marker in Review rows, the text characters ▶ and ▼ in
`td>details>summary::before` and `.toggle::before`, and `details.hint` with ⓘ for explanations.

`--c-indirect` (#1F77B4) is almost the colour of `--c-pos` (#2a78d6), so "through funds" and "gain" look the same.

## Goals / Non-Goals

**Goals:** a Review view that can be scanned by group, charts that can be read without a key in prose, one
disclosure control for the whole page, and no growth of the page beyond the size test limits.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. Group cards

`ReviewSection` writes one `section.review-group` card per group (the `Group` records of `page-graphics`) with an
`h3` and the kinds that have signals. Kinds without a signal and kinds not evaluated go into one `p.empty-kinds`
at the end of the card: "No signal: fund duplication (50% overlap), small position (0.5%)" and "Not evaluated:
behind benchmark, return for risk: the benchmark is turned off with LENS_BENCHMARK=none". A group with no signal at
all shows only its heading and that line. The anchors `review-<kind>` stay on the kind blocks, and the tiles and
chips keep their targets; a tile now targets its group card (`review-group-<group>`).

- **Why:** an empty kind costs one phrase instead of a heading, a toggle and a line.
- **Elements:** four cards, four headings, at most four lines: 12 elements. The kind blocks of empty kinds are gone
  (about 5 elements each).

### D2. Tiles

Each tile lists its kinds as `span` lines: "Behind portfolio 1", "Behind benchmark: not evaluated". Eight lines
for the whole view. The group count stays the large figure. A dotted leader (a `::before` pseudo-element) runs from each label to
its count, so the eye can follow a line, and a count of 0 or "not evaluated" is muted.

### D3. Rows without new elements

A row stays `details.signal` > `summary` > `span.n` + value text + `span.sc`:

- The summary is a grid with the columns subject (flexible), value (`--w-pct`, bold), chart (fixed 300 px) and
  chevron (16 px). The value is the anonymous text node, made bold by the summary's font weight; `span.n` sets the
  normal weight back.
- The context line ("10 shares · bought 2026-07-08", "held directly and through funds") is `span.n::after` with
  `content: attr(data-sub)` on its own line.
- The chevron is `summary::after` (see D6).
- Track names ("1Y", "3Y", "Max") are `span.sc::before` with `content: attr(data-tracks)` and `white-space: pre`,
  placed in a narrow column at the left of the chart, so one pseudo-element holds all three names.

Rows therefore stay at four elements. The `aria-label` of `span.sc` keeps the text equivalent.

### D4. One labelled axis per kind

Above the rows of a kind, one `div.axis` with the chart width holds the labels as `span` elements at their
positions: both ends, zero and the threshold where it is a value (−10%, 1%, 0.5%, 50%, 25% of the result). The axis
draws its own tick marks as background layers like the charts (`Charts.Layers`), so labels and ticks line up with
the chart columns of the rows below. Kinds whose threshold is a count (behind benchmark: two windows, behind
portfolio: two periods) label only zero and the ends.

- **Why:** the scale is per kind already, so labelling it once is enough and costs at most five elements per kind.
- **Alternative:** labels in every row. Rejected: two to three elements per row, about 1,000 for the large test.

### D5. Legend per card

Each card writes one `p.legend` with one `span` per colour or mark its charts use (bar colours, benchmark dot,
dashed threshold). The samples are `::before` pseudo-elements in the colour of the mark, so each entry is one
element. The prose chart keys of `page-graphics` are removed.

### D6. Disclosure building block

A fifth building block in `Style`, "Disclosure":

- a chevron drawn as a rotated square border on `::after` (or `::before` for table rows, where the chevron stays at
  the start), 8 px, in `--muted`, turning from right to down with a short transform transition, and no transition
  with `prefers-reduced-motion`;
- the whole summary or row is the hit area, with a hover background (`--line` at low strength through
  `color-mix`, or the existing panel surface) and the existing focus ring on `:focus-visible`;
- the browser marker is hidden (`list-style: none`, `::-webkit-details-marker`).

It replaces `td>details>summary::before`, `.toggle::before`, the status list summaries and the Review rows. The info
hint (ⓘ) stays as it is, because it opens a popover and not a row; the kind rule moves into it (`details.hint`
after the kind heading) and `details.rule` is removed.

### D7. Colours with one meaning

On the Review view `--c-pos` and `--c-neg` mark only the sign of a return or gap. New data tokens:

- `--c-share` and `--c-share-2` for shares: overlap, value share, and the stacked through-fund (`--c-share`) and
  direct (`--c-share-2`) parts of a company. A teal and a light grey, with dark values.
- `--c-cost` for fees and taxes: a neutral grey, so costs are not read as a loss.

The result in "costs against the result" keeps the colour of its sign. The exposure colours `--c-direct` and
`--c-indirect` stay in the Exposure view.

### D8. Size budget

Rows stay at four elements (D3). Per kind with signals the axis adds up to five elements and the legend up to four
per card; the removed prose keys, rule toggles and empty kind blocks save about the same. The large portfolio test
keeps its limits of 30,000 elements and 3 MB with every kind firing, and task 5.1 records the measured size. If it
does not fit, the fallback is to drop the end labels of the axis (two elements per kind), not to raise the limit.

## Risks / Trade-offs

- [`attr()` content is not read by every screen reader] → the context line and track names are also in the row's
  `aria-label` and in the opened details, so nothing is only in a pseudo-element.
- [A fixed chart width of 280 px leaves less room for the subject on narrow screens] → the subject truncates with an
  ellipsis and keeps its full text in `title`; below 800 px the rows scroll inside their container like the tables.
- [Hiding empty kinds may hide that a rule exists] → every kind is still named in its card's muted line or as a
  heading, and the tile lists every kind.
- [The chevron on table rows changes a look users know] → the position stays at the start of the row, only the
  glyph and the hover change.

## Migration Plan

None. The page is regenerated on every run. Rollback is a revert of the pull request.

## Verification notes

- **Size (task 5.1, large portfolio test, every kind firing, 391 signals):** 2,898,617 bytes and 29,767 of 30,000
  elements, 69 more than before this change. The D8 fallback was not needed.
- **Tests:** `scripts/dev.sh test` passes with 685 tests.
- **Browser (task 5.3, synthetic sample and large test page):**
  - Every closed Review row is 49 px. Opening a row moves nothing above it, and opening a rule hint moves no row.
  - The chevron turns on Review rows, expandable table rows and the status lists of the Data quality view.
  - At 800 px the page does not scroll sideways and no Review list scrolls inside its card. The value column uses
    `--w-pct`; `--w-amtm` was too wide and made the lists scroll at 800 px.
  - The axis drops a label that would sit too close to another; the threshold and zero come first, and a label at
    an end of the scale is aligned to that end.
  - No console errors.
  - Hover backgrounds could not be seen in the hidden browser pane; the rules are checked in `StyleTest`.
- **Found, not caused by this change:** in the synthetic sample at 800 px the fund name column of the Funds table
  collapses to one character. The page from before this change shows the same.
- **Real run (task 5.4):** the page is written with four group cards, 15 signal rows, six axes, four legends, no
  duplicate ids and no NaN.

