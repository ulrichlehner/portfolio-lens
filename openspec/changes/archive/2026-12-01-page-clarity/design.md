# Design

## Context

The review behind this change looked at every view of a page built from `main` at 1440 px with a real portfolio,
and measured with scripts where possible. The facts the decisions rest on:

- `Style` uses nine font sizes (10, 11, 12, 13, 14, 15, 16, 17 and 19 px) and no spacing tokens.
- PP's REST API v1 reports returns and the value breakdown per period, not as a daily series. The page has the
  portfolio and benchmark returns of up to four periods, the money excess per instrument, and the end of each
  instrument's holding window.
- The large portfolio test measures 29,767 of 30,000 elements. Every per-row addition is multiplied by up to 800
  instrument rows (200 instruments × 4 periods) and 391 signal rows.
- The treemap is laid out on the server at 640 × 380 and the Top 20 chart has the same height.
- The bugs found in the same review are fixed separately: the sub-tab stack, the hint chevron, cut chips and
  headers, and the overlap text colour.

## Goals / Non-Goals

**Goals:** the first screen answers "ahead or behind, and why". Type and spacing show the hierarchy and the groups.
Every chart can be read without a key in prose. No text is cut at 1280 px. The size limits hold.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. Type scale

Four size tokens on `:root`: `--fs-s` 12 px (labels, headers, secondary text), `--fs-m` 14 px (body, table
cells), `--fs-l` 17 px (section headings) and `--fs-xl` 22 px (view headings, key figures, the lead sentence). Two
weights, 400 and 600. Every `font-size` of HTML text in `Style` uses a token, and `StyleTest` checks that no other
size appears.

Text inside the SVG charts (treemap tiles, Top 20 bars, overlap matrix) is set in chart units. It scales with the
chart, and the server cuts labels to fit those units, so it stays outside the scale.

- **Why:** fewer sizes make the hierarchy visible. 22 against 17 against 14 is a clear step. 24 px did not fit
  an amount of the form "EUR 123,456.78" in a 150 px tile.
- **Alternative:** a modular scale with five or more steps. Rejected, because the page has no fifth level.

### D2. Spacing scale and cards

Four spacing tokens: `--sp-1` 4 px (inside a group, such as label to figure), `--sp-2` 8 px (between items),
`--sp-3` 16 px (between blocks of a section) and `--sp-4` 32 px (between sections). Margins and gaps of views use
these tokens. Sections of Overview, Performance, Funds and Data quality become cards, the building block that
Review already uses.

### D3. Overview lead card and order

The lead card holds:
- one sentence, "Behind the benchmark by 1.75 pp" or "Ahead of …", in the colour of the sign
- the two returns, "+8.40% vs +10.15%"
- the benchmark name

Then the key figure tiles (securities value, performance-driven change, signals), and in this order:
1. lift and drag (money excess, diverging) next to returns per period
2. contributors
3. signals next to largest companies

From 1280 px, the pairs sit side by side in two columns. Signals pair with largest companies, not with
contributors, because the signals do not depend on the period and stand outside the stacked period variants.

- **Why:** the user's first question, "is my portfolio above or below the benchmark, and what boosts or degrades
  it", is answered by the first two blocks.
- **Elements:** the card adds about 6 elements, and the period chart adds 4 rows of 2 elements each.

### D4. Returns per period chart

One row per period: a label and one `span` whose background layers (`Charts.Layers`) draw two tracks, portfolio
in `--c-pos` or `--c-neg` and benchmark in `--c-bench`, with a zero line. The values are text in the row:
"+8.40% / +10.15%". A period that is not available is a muted row with its reason.

- **Why:** no new data and no element per bar.
- **Alternative:** a line over time. Rejected for now, because it needs new PP requests (see Out of scope).

### D5. Value bridge as a waterfall from zero

The heading line is "52,400.00 (2025-12-01) → 57,950.00 (2026-12-01)". The rows are:
- unrealized gains, realized gains, income, fees, taxes and currency effect, each starting where the previous one
  ended, beginning at zero
- the performance-driven change as a subtotal from zero
- net deposits from the subtotal
- the change in value as a subtotal from zero

The values stand right next to the chart column. The opening and closing marks are removed.

- **Why:** the old scale could not show 52,400 next to +6,200, so both totals became squares. Starting at zero
  shows the changes, which are what the bridge is about. The totals are figures, not bars.

### D6. Instrument table with fewer columns

The visible columns are:
- instrument, with the count chip of its signals and its markers at the end of the cell (D8)
- return
- vs benchmark (pp)
- contribution, with a bar on both sides of a zero line behind the amount, as in the Overview rankings
- volatility
- max drawdown

The name is the disclosure control. The opened row is one `tr.detail` with one cell whose text holds the
currency part, dividends, costs, money excess and the benchmark return of the holding window as lines
(`white-space: pre-line`).

- **Elements:** 5 cells and the chip column fewer, plus 1 `tr`, 1 `td` and 2 for `details` and `summary`: two
  fewer per row, and fewer chips.
- **Sorting:** money excess is no longer a column. Sorting by excess return replaces it.

### D7. Sold group

Sold rows go into a second `tbody` with a header row, "Sold in this period". The sort script already sorts one
`tbody` and now sorts each `tbody`, so the groups keep their order. The sale date is the end of the holding window.
Where it is unknown, the row says only "sold".

### D8. One count chip

A row with signals shows one chip, "1 signal" or "3 signals". It links to the first signal, and its title names the
kinds. In the Performance tables it floats at the end of the name cell, like the markers, so the chip column is
gone. The Funds table keeps its column with the count chip, narrowed to `--w-chips` 11 ch.

### D9. Review row layout

The grid becomes `minmax(14em,26em) var(--w-pct) minmax(300px,1fr) 16px`, so the value follows the subject and
the chart grows with the window. The value and the subject's first line share a baseline (`align-items:
baseline` on the first row). Track names use the bar's line height, so each name is centred on its track.

### D10. Opened Review row as lines

The details text gets a newline per measured value and before the reason, and `white-space: pre-line`. This adds no
element, which matters with 391 signals.

### D11. Exposure chart pane

`@media (min-height:960px) and (min-width:1100px)`: the tab list is hidden and both chart panels show, one below the
other, in the sticky pane. Below that height the tabs stay as they are. The address and the tab state are kept, so
switching the window size changes nothing else.

- **Why:** the empty quarter of the screen gets real content. Stretching the treemap would need a layout per window
  size.

### D12. Titles and units

`ViewScript` sets `document.title` on every view change. The Exposure script hands the grouping heading to it
instead of writing the title itself. "pp" is written as `<abbr title="percentage points">pp</abbr>` where it
stands in text. In axis labels and chart text it is plain, because the row's text equivalent spells it out.

### D13. Data quality note

The unresolved value below 1% of the securities value is shown as a note (no ⚠, muted). At 1% or more it is a
warning, as before.

## Risks / Trade-offs

- [Moving five columns into the opened row hides figures some readers scan] → the opened row shows them all, and
  the sort keys stay in the cells.
- [Two-column Overview on medium screens] → the columns collapse to one below 1280 px.
- [The 960 px height threshold] → on lower windows the tabs stay, which is today's behaviour.
- [Size budget] → task 5.1 measures the large test after each PR. The fallback is to drop the opened-row text
  for sold instruments, not to raise the limit.

## Migration Plan

None. The page is regenerated on every run. Each of the three pull requests can be reverted on its own.

## Verification notes

- **Pull request 1 (foundations and Overview):**
  - `scripts/dev.sh test` passes with 696 tests.
  - Large portfolio test: 2,907,049 bytes and 29,829 of 30,000 elements, 62 more than before. The margin for
    pull requests 2 and 3 is small. Pull request 2 must lose elements in the instrument table (D6) as planned.
  - Real page at 1440 × 1000:
    - The Overview opens with the lead card ("Behind the benchmark by … pp") and the two returns.
    - Lift and drag and returns per period sit side by side, as do signals and largest companies.
    - The tab title follows the view, for example "Portfolio Lens · Data quality".
  - Found and fixed in the browser: the Overview stacked its period variants like the Performance view, so a short
    period left space below. The period cannot be switched on the Overview, so its other variants leave the layout.
- **Pull request 2 (Performance):**
  - `scripts/dev.sh test` passes with 694 tests. The chip-fitting tests of the bug fix are replaced by count chip
    tests.
  - Large portfolio test: 2,737,467 bytes and 27,574 of 30,000 elements, 2,255 fewer than after pull request 1.
  - Real page at 1440 × 1000:
    - The instrument table fits its card without sideways scrolling, no header, chip or marker is cut, and every
      row is 29 px high.
    - Sold instruments form their own group with the sale date.
    - An opened row lists the five figures one per line.
    - The value bridge starts at zero and ends with the change in value.
  - Found and fixed in the test run: the bar step rebuilt the rows without their detail text, so no row could be
    opened.
- **Pull request 3 (Review, Exposure, Funds, Data quality):**
  - `scripts/dev.sh test` passes with 697 tests.
  - Large portfolio test: 2,737,526 bytes and 27,572 of 30,000 elements.
  - Real page in the browser:
    - At 1440 × 1000:
      - The Review value follows its subject on its first line, the chart takes the rest of the row, and every
        axis labels zero.
      - An opened row shows one value per line and the reason last, and sold instruments say "sold" with the
        date.
      - Exposure shows the treemap and the Top 20 below each other without tabs.
      - A small unresolved value is a note without the warning marker.
    - At 1280 px no view cuts text and no table scrolls sideways. The Funds table needed its minimum width
      lowered from 90em to 78em, because its chip column is now the narrow count chip.
    - At 800 px no view cuts text and the page does not scroll sideways.
    - The dark theme of Overview and Performance looks as intended. The user checked light and dark on the real
      page (task 5.3).
  - The overlap matrix now keeps its own aspect instead of the 640 × 380 box, so the matrix and its labels are
    shown at their natural size. Its labels are SVG text in chart units.
  - Found, not caused by this change: when every fund composition comes from the cache, the "Composition date"
    column of the Funds table is empty.
