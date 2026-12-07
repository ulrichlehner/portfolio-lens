# page-views Specification

## Purpose

Organises the Lens page into separate views with an Overview as the entry point, so each view has its own layout
and controls, and keeps the layout stable while the user switches views, periods and tabs.

## Requirements

### Requirement: Views
The page SHALL present its content as the views Overview, Performance, Strategy, Signals, Breakdown, Funds and Data
quality, in this order. Signals is the view other requirements call the Review view, and Breakdown the one they call
the Exposure view; their address ids stay `review` and `exposure`. With scripts one view SHALL be shown at a time,
and Overview SHALL be shown when the address names no view.

#### Scenario: First opening
- **WHEN** the page is opened without an address fragment
- **THEN** the Overview view is shown and no other view is visible.

#### Scenario: Saved address of the Review view
- **WHEN** the page is opened with an address that names the view `review`
- **THEN** the Signals view is shown and its tab is selected.

#### Scenario: Strategy view
- **WHEN** the user selects the Strategy tab
- **THEN** the Strategy view is shown with its verdict first.

### Requirement: View navigation
The top bar SHALL offer one tab per view, operable by keyboard, exposing the selected tab to assistive
technology. The Signals tab SHALL show the number of signals that fired as a badge, and no badge without signals.
Every link on the page that leads to content of another view SHALL switch to that view and bring the target into
view below the top bar.

#### Scenario: Follow the data quality line
- **WHEN** the user activates the data quality line in the Overview view
- **THEN** the Data quality view is shown with its heading visible below the top bar.

#### Scenario: Signal chip
- **WHEN** the user activates a signal chip in the Performance instrument table
- **THEN** the Signals view is shown and the signal is in view and marked as selected.

#### Scenario: Signal badge
- **WHEN** 15 signals fired
- **THEN** the Signals tab shows "15" in a round badge in the accent colour, and the tab's name keeps its place.

### Requirement: View in the page address
The selected view SHALL be kept in the page address together with the existing address state, so that reloading
or sharing the address shows the same view. An address without a view part SHALL open Exposure when it names a
grouping, chart kind or treemap level, Performance when it names a period or performance sort, and Overview
otherwise.

#### Scenario: Reload
- **WHEN** the user reloads the page while the Funds view is shown
- **THEN** the Funds view is shown again.

#### Scenario: Address of an earlier page
- **WHEN** the page is opened with an address that names the Sector grouping and no view
- **THEN** the Exposure view is shown with the Sector grouping.

### Requirement: Views without scripts
Without scripts all views SHALL be shown one below the other in their order, each with its heading, and the view
tabs SHALL work as links to the headings.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** all six views are shown below each other and activating the Funds tab scrolls to the Funds heading.

### Requirement: View toolbars
Controls that affect only one view SHALL be shown in that view's toolbar below the top bar: "Breakdown by" and
the company search in Exposure, the period tabs in Performance. The top bar SHALL NOT contain them.

#### Scenario: Performance view
- **WHEN** the Performance view is shown
- **THEN** its toolbar shows the period tabs and neither the grouping selector nor the company search is visible.

### Requirement: Overview content
The Overview view SHALL open with the lead card, then show what lifts and drags against the benchmark, the
returns per period, the largest contributors, the first five signals, the five largest company exposures and the
data quality line. Each part SHALL lead to its view. It SHALL use only data the page has.

#### Scenario: Behind the benchmark
- **WHEN** the comparison before taxes of the 1-year period is behind by 500 with +9.86% against +10.57% on the same money
- **THEN** the lead card leads with the comparison before taxes and shows the row "Before taxes" with +9.86%, +10.57%, -EUR 500 and -0.71 pp first in its comparison table, followed by the row after taxes when a tax rate is known.

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured
- **THEN** the lead card shows the time-weighted return without a comparison and states how to set a benchmark, and the other parts are shown.

#### Scenario: No trades
- **WHEN** the file contains no trade
- **THEN** the Overview shows the securities value, the largest exposures and the data quality line, and states that there is no performance yet.

### Requirement: Overview lead card
The lead card SHALL show four parts in this order: the verdict before taxes, worded by the level of the gap, with the
difference in money and in percentage points at the same weight; a table of both returns and their difference in
money and points, before and, with a tax rate, after taxes; the largest drags and lifts against the benchmark in two
lists; and the sources: the benchmark's name and ISIN, the TTWROR and IRR as Portfolio Performance shows them, and the
tax rate's source, or without a rate how to set one. Under the verdict it SHALL show the scale of the usual swings
when there is one.

#### Scenario: Rate matched from the bookings
- **WHEN** the tax rate was matched to the Austrian capital gains tax from the bookings
- **THEN** the table's second row is "After taxes 27.50%" and the sources name "Austrian capital gains tax, matched from your bookings".

#### Scenario: Money and points in the verdict
- **WHEN** before taxes the portfolio returned +8.00% and the benchmark +9.00% on the same money, a difference of -500, and the usual swing is 0.40 pp
- **THEN** the verdict reads "Clearly behind the benchmark by EUR 500 and 1.00 pp before taxes" and the table's first row shows -EUR 500 and -1.00 pp.

#### Scenario: About level
- **WHEN** the same difference of -500 and -1.00 pp has a usual swing of 3.00 pp
- **THEN** the verdict reads "About level with the benchmark: EUR 500 and 1.00 pp behind before taxes".

#### Scenario: Within the usual swings
- **WHEN** the same difference has a usual swing of 0.80 pp
- **THEN** the verdict reads "Behind the benchmark, within the usual swings, by EUR 500 and 1.00 pp before taxes".

#### Scenario: History too short
- **WHEN** the same difference has no usual swing
- **THEN** the verdict reads "Behind the benchmark by EUR 500 and 1.00 pp before taxes" and a line says that at least 36 months are needed to judge the size of the gap.

#### Scenario: Drags and lifts
- **WHEN** four instruments have a money excess of -1,700, -500, -300 and -100 and two of +600 and +20
- **THEN** the list "Cost the most" shows the first three, largest first, and "Helped the most" the two, the same instruments as the ranking below the card.

#### Scenario: No lifts
- **WHEN** no instrument has a positive money excess
- **THEN** only the list "Cost the most" is shown, at the full width.

#### Scenario: Figures of Portfolio Performance
- **WHEN** PP reports a TTWROR of +8.00% and an IRR of +7.50% for the period
- **THEN** the sources show "In Portfolio Performance" with "TTWROR +8.00% · IRR +7.50% · after taxes and fees".

#### Scenario: Benchmark named
- **WHEN** the benchmark has the name "Vanguard FTSE All-World UCITS ETF (USD) Accumulating"
- **THEN** the sources show "Benchmark" with "Vanguard FTSE All-World UCITS ETF (USD) Accumulating · IE00BK5BQT80, price return".

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured and the period has contributions
- **THEN** the lead card lists the largest losses and gains by contribution instead of what cost and helped the most.

#### Scenario: Without a tax rate
- **WHEN** no tax rate is set or matched
- **THEN** the table has one row "Before taxes" and the card says how to set `LENS_TAX_RATE`.

### Requirement: Performance sub-tabs
The Performance view SHALL show its key figures and the instrument table, followed by sub-tabs for the value
bridge, the contributions by instrument kind and, when available, the open lots. One sub-tab SHALL be shown at a
time and the selection SHALL apply to every period.

#### Scenario: Switch sub-tab
- **WHEN** the user selects the open lots sub-tab and then the 3-year period
- **THEN** the open lots sub-tab stays selected and shows the open lots.

### Requirement: Chip column keeps row height
A row of the Performance tables with signals SHALL show one chip with the number of signals at the end of its name
cell, so that a row with a chip has the same height as a row without and needs no column of its own. The chip
SHALL lead to the first signal in the Review section and name the signal kinds in its title. No chip label SHALL be
cut.

#### Scenario: Row with three signals
- **WHEN** an instrument fires three signal kinds
- **THEN** its row shows one chip "3 signals" with the three kinds in its title, has the height of the other rows, and the Review view lists all three.

### Requirement: Stable layout across views
Switching views, periods or sub-tabs, sorting a table and opening a row SHALL NOT change the position or width of
table columns and SHALL NOT move content above the element the user acted on. A period built on demand MAY change
the height of the content below the period selector. Showing or hiding the scrollbar SHALL NOT shift the page
horizontally.

#### Scenario: Period switch
- **WHEN** the user switches the Performance view from 1 year to 3 years
- **THEN** every column of the instrument table keeps its position and width, and the toolbar and key figures do not move.

#### Scenario: View switch
- **WHEN** the user switches from Overview, which fits the viewport, to Exposure, which scrolls
- **THEN** the top bar and the view tabs keep their horizontal positions.

### Requirement: Figures with equal digit widths
Numbers in tables and key figures SHALL use digits of equal width, so that values in a column align and a changed
value does not change the width of its cell.

#### Scenario: Sorted amounts
- **WHEN** the instrument table is sorted by contribution
- **THEN** the decimal positions of the amounts in the contribution column are aligned.

### Requirement: Views use the design system
Views, toolbars, tabs and the key figure row SHALL use the page's existing tokens and building blocks, in the
light and the dark theme, and SHALL add no colour, radius, control height or shadow value.

#### Scenario: Dark theme
- **WHEN** the page is shown in the dark theme
- **THEN** the view tabs, toolbars and key figures use the dark values of the existing tokens.

### Requirement: Disclosure control
Every element of the page that opens and closes in place SHALL use one disclosure control of the design system: a
drawn chevron that turns when the element is open, a hover background on the whole clickable row and a visible
focus ring for the keyboard, placed as the design guide's "Controls and markers in the gutter" requires. It SHALL
work without scripts where the element is a native disclosure, and SHALL use the existing tokens in the light and
the dark theme.

#### Scenario: Review row and table row
- **WHEN** the user moves the pointer over a Review signal row and then over an expandable row of the Funds table
- **THEN** both rows show the same hover background and the same chevron, and opening either turns its chevron.

#### Scenario: Keyboard
- **WHEN** the user reaches a disclosure with the Tab key
- **THEN** it shows the focus ring and opens with Enter or Space.

#### Scenario: Chevron in the gutter
- **WHEN** the Funds table shows an expandable fund row
- **THEN** its chevron is left of the card's alignment line and the fund name starts on it.

### Requirement: Type scale
The page SHALL use four font sizes, for labels, body text, headings and figures, and two font weights. A view
heading SHALL be larger than a section heading, and a section heading larger than body text. Section headings
SHALL NOT look like links; a link to another view SHALL be a separate control next to the heading.

#### Scenario: Overview section heading
- **WHEN** the Overview view is shown
- **THEN** each section heading is set in the heading size in the text colour, and its link to the view is a separate control.

### Requirement: Spacing groups
Spacing SHALL show grouping in three steps: a small gap within a group, a medium gap between items of a section and
a large gap between sections. Each section of Overview, Performance, Funds and Data quality SHALL be a card. No
section SHALL be followed by empty space that belongs to no content.

#### Scenario: Performance sub-tab
- **WHEN** the value bridge sub-tab is shown under a short period
- **THEN** the space below the bridge is the large section gap, not the height of another sub-tab.

### Requirement: Units explained
Wherever a key figure or the lead card shows a difference of two returns in percentage points ("pp"), the two
returns SHALL be shown next to it and "pp" SHALL carry the title "percentage points". The info hint of the excess
return SHALL define the unit in one sentence. In tables and charts the unit SHALL be named in the header, legend or
text equivalent.

#### Scenario: Excess figure
- **WHEN** the excess return of the period is −1.75 pp
- **THEN** the figure reads "−1.75 pp" with "+8.40% vs +10.15%" below it, and hovering "pp" shows "percentage points".

### Requirement: Page title names the view
The browser tab title SHALL be "Portfolio Lens · " followed by the name of the shown view, and on the Exposure
view the selected grouping, for example "Portfolio Lens · Exposure by Country". Without scripts the title SHALL be
"Portfolio Lens".

#### Scenario: Switch to Review
- **WHEN** the user switches from Overview to Review
- **THEN** the tab title changes from "Portfolio Lens · Overview" to "Portfolio Lens · Review".

### Requirement: Text is not cut
On a viewport at least 1280 CSS pixels wide no label, chip, header or figure SHALL be cut with an ellipsis and no
table SHALL scroll sideways, except names of instruments and companies, which keep their full name in the title.

#### Scenario: Instrument table at 1280 pixels
- **WHEN** the Performance view is shown on a viewport 1280 pixels wide with a benchmark
- **THEN** every column of the instrument table is visible without sideways scrolling and every header is shown in full.

### Requirement: One tab design
View tabs, period tabs, sub-tabs and chart tabs SHALL share one design: the text of the first tab SHALL start at
the left edge of the content below, the selected tab SHALL be marked by the accent underline and the text colour
only, and selecting or hovering a tab SHALL NOT change the width or position of any tab.

#### Scenario: Selecting a tab
- **WHEN** the user selects the Performance tab after the Overview tab
- **THEN** no tab moves or changes width, and the text of the Overview tab starts at the left edge of the view heading.

### Requirement: Periods within the page size
The page SHALL carry every available period within the page size limits of the large portfolio test, 30,000
elements and 3 MB. Only the default period SHALL be rendered as markup; the others SHALL be embedded as data and
built by the script when selected, with the same figures, tables and charts the server renders.

#### Scenario: Seven periods of a large portfolio
- **WHEN** a portfolio of 200 instruments has all seven periods available
- **THEN** the page stays below 30,000 elements and 3 MB, and selecting 10 years shows its key figures, instrument table, bridge, kinds and rankings.

#### Scenario: Same output as the server
- **WHEN** the script builds the default period from its embedded data
- **THEN** its key figures, table rows and chart styles equal the markup the server rendered for that period.

### Requirement: Lead card chart
The lead card of the Overview and of the Strategy view SHALL show a growth chart next to its table on wide screens and
below it on narrow ones: growth of 100 over the card's period for the portfolio, the benchmark and gold, before taxes,
with the end value of each line printed at its end. A period with fewer than two month intervals SHALL show no chart.

#### Scenario: Wide screen
- **WHEN** the Overview is at least 1100 pixels wide and the period is 1 year
- **THEN** the chart fills the right side of the lead card next to the table, with three lines and their end values.

#### Scenario: Short period
- **WHEN** the period has fewer than two month intervals
- **THEN** the lead card shows no chart and its table takes the width.

### Requirement: Lead card against gold
With gold prices, the lead card SHALL add one line below its table: ahead of or behind gold in money and in
percentage points, before taxes like the verdict, with gold named. Without gold the line SHALL be left out.

#### Scenario: Behind gold
- **WHEN** the portfolio is ahead of the benchmark but behind gold before taxes
- **THEN** the verdict and the card's state follow the benchmark, and the gold line says "Behind gold" with its marker in the bad colour.

### Requirement: Lead card comparison date
When the comparison date is earlier than the holdings valuation date, the sources of the lead card on the Overview and
in the Strategy view SHALL name the comparison date and that it is the last day with prices for the yardsticks. When
both dates are the same, the sources SHALL NOT add this line.

#### Scenario: Compared up to the day before
- **WHEN** the holdings are valued on 2026-12-03 and the comparison date is 2026-12-02
- **THEN** the lead card sources show "Compared up to 2026-12-02, the last day with benchmark prices".

#### Scenario: Same day
- **WHEN** the comparison date is the valuation date
- **THEN** the lead card sources show no comparison date line.

### Requirement: Lead card date range
When the comparison start is after the first trade, the Overview SHALL title the period since the first trade with the
range from the comparison start to the comparison date and say next to it why the comparison starts there. The
Performance view SHALL keep the range of the whole history and say that the benchmark comparison starts later. The
period's label SHALL stay "Since first trade".

#### Scenario: Benchmark history starts later
- **WHEN** the first trade is on 2023-03-06, the first benchmark price is from 2024-01-02 and the comparison date is 2026-07-20
- **THEN** the Overview shows "Since first trade" with the range "2024-01-02 to 2026-07-20" and the line "The comparison starts on this day because no benchmark prices exist earlier."

#### Scenario: Gold compared
- **WHEN** the comparison start is 2024-01-02 and gold is compared
- **THEN** the line reads "The comparison starts on this day because no benchmark or gold prices exist earlier."

#### Scenario: Prices cover the first trade
- **WHEN** the benchmark prices start before the first trade
- **THEN** the range runs from the day before the first trade as before and no line is added.

#### Scenario: Performance view
- **WHEN** the comparison start is 2024-01-02 and the first trade is in 2023
- **THEN** the Performance view's range still opens on the whole history and a line says the comparison with the benchmark starts on the first day with benchmark prices.
