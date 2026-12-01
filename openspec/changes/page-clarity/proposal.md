# Proposal

## Why

The page holds the right data but does not answer the first question a reader has: is the portfolio ahead of or
behind its benchmark, and which positions lift or drag it? A review of every view on a real portfolio at 1440 px
found more:

- **Hierarchy:** nine font sizes from 10 to 19 px. View headings are barely larger than body text, and the Overview
  section headings are blue links that look like data.
- **Grouping:** gaps between sections are arbitrary, so spacing does not show what belongs together.
- **Charts:**
  - The value bridge shows the opening and closing values as small squares, because its scale only fits the
    changes.
  - The contribution bars in the instrument table are thin lines under the numbers, with no zero line.
- **Benchmark:** the page never says which benchmark it compares with, and "pp" is never explained.
- **Sold instruments:** a sold position is marked by a small "sold" chip that is easy to miss.
- **Instrument table:** 12 columns run past the right edge at 1440 px.
- **Exposure:** the treemap pane ends after 360 px and leaves a quarter of the screen empty next to a long table.
- **Review rows:** the value sits far from its subject, and an opened row is one long sentence.

The bugs found in the same review (an empty space under Performance, a stray chevron, cut chips and headers,
unreadable overlap cells) are fixed separately in `fix/page-layout-bugs`.

## What Changes

**Foundations (every view)**
- **Type scale:** four sizes and two weights. Headings, labels, body text and figures each use one size.
- **Spacing scale:** small gaps inside a group, medium between items, large between sections. Each section of
  Overview, Performance, Funds and Data quality is a card, as in Review.
- **Alignment:** a value aligns with the first line of its label. Chart track names are centred on their bars.
- **No cut text:** at 1280 px and wider no text is cut and no table scrolls sideways.
- **Units:** "pp" stands next to the two returns it is the difference of ("+8.40% vs +10.15%"), and its title and
  the info hint spell out "percentage points".
- **Titles:** the browser tab title names the view: "Portfolio Lens · Performance", and on Exposure
  "Exposure by Country".

**Overview: the answer first**
- A lead card says whether the portfolio is ahead of or behind the benchmark in the period, by how many
  percentage points, and the two returns. It names the benchmark.
- "What lifts and drags against the benchmark": the instruments by money excess as one diverging chart, the
  largest lift and drag first, each with its amount next to the bar.
- Portfolio and benchmark return for every available period (YTD, 1 year, 3 years, since the first trade) as
  paired bars. This uses figures the page already has.
- Contributors, signals and largest companies follow. From 1280 px the cards sit in two columns.

**Performance**
- The benchmark is named in the key figures, with its identifier and "price only".
- **Instrument table:**
  - Columns: return, return against the benchmark in pp, money contribution with a bar on both sides of a zero
    line, volatility and maximum drawdown.
  - Currency part, dividends, costs, money excess and the benchmark return of the holding window move into the
    opened row.
  - The signal column shows one chip with the number of signals that leads to Review.
- **Sold instruments:** a group "Sold in this period" at the end of the table, each row with its sale date and
  muted. Review rows of sold instruments say "sold" with the date.
- **Value bridge:** "52,400.00 → 57,950.00" as the heading line. Then a waterfall from zero:
  - the parts of the performance-driven change, then its subtotal
  - net deposits
  - the change in value

  Each bar starts where the previous one ended, with its value next to it. Opening and closing values are no longer
  drawn as marks.

**Review**
- Each row shows the subject, its value right next to it, then the chart, which takes the rest of the width.
- An opened row shows one line per measured value and the reason on its own line.
- Every axis labels zero. An axis of amounts names the currency.
- "Left out of the evaluation" lists only entries that are not zero, or says that nothing was left out.

**Exposure, Funds and Data quality**
- "Breakdown by" becomes "Group by". The view keeps the name Exposure.
- On a window at least 960 px high, the chart pane shows the treemap and the Top 20 chart below each other instead
  of as tabs, and stays in view while the table scrolls. The empty quarter of the screen is used for content.
- Overlap matrix labels use the label size and are not cut.
- An unresolved value below 1% of the securities value is a note, not a warning.
- The Data quality list has no line without content.

This is a `feat` and releases a MINOR version. The look of `index.html` is not part of the public interface, so
nothing is breaking. Delivered in three pull requests:
1. foundations and Overview
2. Performance
3. Review, Exposure, Funds and Data quality

### Out of scope

- A chart of portfolio and benchmark value over time. PP's REST API reports returns per period, not a daily series.
  Building one would need new PP requests and is a change of its own.
- New signal kinds, thresholds or calculations. New settings, `status.json` fields or cache entries.
- Interactive chart features such as zoom or tooltips per mark.
- Printing and export.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `page-views`:
  - "Overview content": a lead card against the benchmark, lift and drag, and returns per period
  - "Chip column keeps row height": one count chip
  - new requirements "Type scale", "Spacing groups", "Units explained", "Page title names the view" and "Text is not
    cut"
- `performance-view`:
  - "Performance summary": the benchmark is named
  - "Instrument table": fewer columns, details in the opened row, a group of sold instruments
  - "Value bridge": opening and closing in the heading line, subtotals
  - "Largest contributors": lift and drag against the benchmark first
- `page-graphics`:
  - "Overview charts": diverging money excess and paired period returns
  - "Performance charts": a waterfall from zero and a contribution bar with a zero line
- `review-signals`:
  - "Review signal rows": value next to the subject, one line per measured value, sold date
  - "Review chart axis and legend": zero always labelled, currency on amount axes
- `breakdown-view`:
  - "Grouping selector": "Group by" and the title
  - "Chart tabs": both charts below each other in a tall window
  - "Overlap chart": readable labels
  - "Data quality warning": a note below 1% unresolved

## Impact

- **Code:** `page/Style` (type and spacing tokens), `page/OverviewSection`, `page/PerformanceSection`,
  `page/ReviewSection`, `page/PageWriter` (Exposure, Funds, Data quality, title), `page/Charts`, `page/Texts`,
  `page/ViewScript` (title per view), and tests. No change outside `page/` except tests.
- **Page size:** the large portfolio test must stay below 30,000 elements and 3 MB. Moving five instrument columns
  into the opened row removes cells. The lead card and the period chart add a fixed number of elements, not one per
  row.
- **Docs:** README description of the views.
