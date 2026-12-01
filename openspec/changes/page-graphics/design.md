# Design

## Context

See proposal.md, Why. After `page-views` the page renders every period on the server as stacked variants, uses
fixed table layouts with `ch` column widths, and has a page size test with a synthetic large portfolio that must
stay below 3 MB and 30,000 elements. At the end of `page-views` it measured 2,473,383 bytes and 29,656 elements,
so there is room for about 340 more elements. Most of that markup is in rows that repeat per period: the instrument
table and the open lots, four periods each.

Charts exist today as inline SVG: the treemap and bars of Exposure, the overlap matrix of Funds and the coverage bar
of Data quality (`PageWriter`, `rect class="cov-…"`). The key figures of Exposure, Overview and Performance use the
`.summary` card with a `dl`.

## Goals / Non-Goals

**Goals:**

- One small chart vocabulary that every view uses: a bar on a zero line, a stacked bar, a threshold line, a
  benchmark dot, a waterfall.
- No new element in a row that repeats per period.
- Charts that read correctly without scripts, without colour and with a screen reader.

**Non-Goals:**

- A general chart library or a client-side chart renderer.
- Axes with ticks and gridlines. Each chart shows its own values as text, so the scale only needs to be
  consistent within one chart or one column.

## Decisions

### D1. Table bars as cell backgrounds, not elements

A bar in a table cell is drawn with a CSS background on the existing cell. This covers the contribution and the
excess return columns of the instrument table, the Overview contributor, excess and exposure lists, the kind table and
the value bridge. `Charts.cellBar` writes custom properties on the cell, for example
`style="--z:29.7%;--a:29.7%;--b:100%;--bc:var(--c-pos)"`. The rule `td.bar` draws a 3 px bar from `--a` to `--b`
at the bottom of the cell and a short zero line at `--z`. The value text stays in the cell above the bar. Columns
that carry a bar and have room for it use the column kind `BAR_AMOUNT`, which shares the rest of the width with the
name column.

- **Why:** it adds no element per row and period, keeps the column widths of `page-views` (D5) and needs no script.
- **Alternatives:** an inline SVG per cell would add 3 to 4 elements per row and period, about 2,000 elements in
  the large portfolio, which is over the limit. A `span` bar per cell would add one element per row and period,
  about 600 elements, still over the limit.

The return against the benchmark in the instrument table is the bar of the excess return column (instrument return
minus benchmark return), drawn only with a benchmark.

The Overview contributor and excess rankings become one list each, from the largest gain to the largest loss, so the
bars of both signs share one zero line and one scale. They were two columns side by side.

The value bridge is a waterfall in its own table: each part is a step from the running total before it to the
running total after it, net deposits are a step in `--muted`, and the opening value, the change from performance
and the closing value are a mark at their position. A mark is used instead of a bar from zero, because the scale of
the waterfall does not contain zero (D4).

### D2. Review charts as background layers on one element

A Review chart is one `span` with `role="img"`, an `aria-label` with the text equivalent and an inline style of
layered backgrounds (`Charts.Layers`): a bar is a `linear-gradient` of full width and the height of one track, a
dot a `radial-gradient` positioned in percent, the threshold a 1 px dash pattern repeated vertically, the zero line a
1 px layer. A chart has three tracks of 7 px, one per period where a kind compares periods.

- **Why:** a Review row needs several marks (two windows, a threshold, a dot). Layers draw them without an element
  each. The first version used inline SVG with one element per mark, which went over the element limit at scale.
- **Alternative:** inline SVG. With percentage coordinates it would keep dots round, but each mark is an element.

The coverage bar in the data quality line is one `span` with a `linear-gradient` of the coverage segments.

### D3. Element budget

The size test limits stay at 3 MB and 30,000 elements. The large portfolio test fires every signal kind at scale
(391 signals, among them 53 lots at a loss and 9 small positions). A Review row is one `details` element whose
`summary` holds the subject, the chart and the short value and which opens the measured values and the reason below
it: four elements, as many as the list item with its three inline elements before.

A lot at a loss also adds a chip to its instrument row in each of the four period tables, so with every kind firing
the page measured 30,170 elements. The name cell of a marked instrument row ("sold", "recent") therefore no longer
wraps the name and its markers in a flex container with a span for the name. The markers float at the end of the
cell and the name truncates before them, which saves two elements per marked row and period. The markers now sit at
the end of the name cell instead of right after the name.

- **Why:** raising the limit would hide growth that the next change then cannot see.
- **Measured (task 5.1):** see "Verification notes".

### D4. Scales

- Table bars are scaled to the largest absolute value in the column for that period (spec "Charts keep the layout
  stable"). Columns with both signs place the zero line where the column's negative maximum ends, so the zero line
  is at the same position in every row of the column.
- Review charts are scaled per kind, so rows of one kind can be compared. Percentage point gaps use the largest
  gap of the kind. Shares and returns use the largest of the value and the threshold.
- The waterfall is scaled from the smallest to the largest running total of the period with a small margin. It does
  not include zero, because the steps would be too small to see next to the opening value.

### D5. Colour tokens

New data colour tokens on `:root` with light and dark values: `--c-pos` and `--c-neg` for the sign of a value and
`--c-bench` for benchmark marks. Held via funds reuses `--c-direct` and `--c-indirect`, and the small coverage bar
reuses the `--cov-*` tokens. Threshold lines use `--fg` with a dash, because a threshold is a rule rather than data.
The accent stays for controls.

The pair for `--c-pos` and `--c-neg` is chosen so it is distinguishable with red-green colour blindness (blue and
orange). Direction and sign carry the meaning anyway (spec "Signs, direction and marks besides colour").

### D6. Review layout

- **Group tiles:** a row of four `a.tile` cards (performance, structure, lots, costs) that lead to the first kind
  block of the group through the view links of `page-views` (`data-view`, `data-target`). A tile without signals is
  muted. A kind that was not evaluated is named in the tile line.
- **Rows:** a `details` element per signal (D3). Its summary is a grid of subject (`--w-name`), chart (flexible) and
  short value (`--w-amtm`), so every closed row has the same height. Opening it shows the measured values and the
  reason below and moves nothing above it. It works without scripts.
- **Rule:** the rule text of a kind is in a `details` element below the kind heading, next to a one-line chart key.
- **Lots:** a heading line per instrument with "n lots", then one chart row per lot labelled with the number of
  shares and the purchase date.
- Each signal row keeps the id of the signal, so the chips of `page-views` still lead to it, and the view script
  still marks it as selected.

### D7. Tiles

The tile style is the existing card of `.summary dl>div` (panel surface, `--r-l`, 12 px label, 19 px figure in
tabular digits, one 12 px context line). Exposure, Overview and Performance already use it. The Funds view
(`#funds-figures`: funds held, value in funds, fund pairs over the overlap threshold) and the Data quality view
(`#quality-figures`: looked through, funds with a composition, data status) get a row of it. The Review tiles are
links and use `a.tile` with the same measures.

### D8. Text equivalents

The renderer builds the `aria-label` from the same formatted values the row shows (spec "Charts use data the page
has"): for example "3 years −1.04 pp, since first trade −59.00 pp, threshold 2 windows below". For table bars the
cell text is the text equivalent and the background is decorative.

## Risks / Trade-offs

- [Gradient bars do not print in some browsers unless "background graphics" is enabled] → the values stay as text,
  and printing is out of scope.
- [The element budget at scale is tight] → Review rows cost no more elements than before (D3), and the size test
  records the margin.
- [Background layers cannot carry a tooltip per mark] → the short value is on the row, and the full values and the
  reason open below it.
- [Charts on narrow screens become too small to read] → Review rows keep a minimum chart width and scroll inside
  their container like the `page-views` tables. Checked at 800 px in the browser task.
- [Colour pair against the existing exposure colours] → `--c-pos` and `--c-neg` are not used in Exposure, and the
  browser task compares both themes.

## Migration Plan

None. The page is regenerated on every run. Rollback is a revert of the pull request.

## Verification notes

- **Size (task 5.1, large portfolio test):** 2,874,971 bytes and 29,698 of 30,000 elements with 391 signals. Every
  kind fires: the synthetic trades of that test have open lots 10 % to 28 % below their entry value on every fifth
  instrument (a second such lot on every tenth), and every fourth directly held company is a small position. The
  test asserts that every kind fires. Before the floating markers (D3) the same page had 30,170 elements.
- **Floating markers (synthetic sample page):** a long name in a marked row truncates with an ellipsis before the
  marker, the marker stays visible and the row stays 31 px.
- **Browser (task 6.2, synthetic sample page, light theme):**
  - The column edges of the instrument table are identical in the 1-year, 3-year and year-to-date variants.
  - Data rows of the instrument table are 31 px with and without bars.
  - Closed Review rows are 42 px for every kind. Opening a row moves nothing above it.
  - A chip in the instrument table opens Review and marks its signal as selected below the top bar.
  - At 800 px the page does not scroll sideways.
  - No console errors.
  - After the first look, two fixes were made. Wide-column bars are drawn beside the value instead of under it.
    Review chart ranges get a 3% margin, so a benchmark dot at the end of the range is not cut.
