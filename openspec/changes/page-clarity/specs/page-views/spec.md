## MODIFIED Requirements

### Requirement: Overview content
The Overview view SHALL open with a lead card that states whether the portfolio is ahead of or behind the
benchmark in the selected period, the excess in percentage points, both returns and the benchmark's name. Then it
SHALL show what lifts and drags against the benchmark, the returns per period, the largest contributors, the first
five signals, the five largest company exposures and the data quality line. Each part SHALL lead to its view. It
SHALL use only data the page has.

#### Scenario: Behind the benchmark
- **WHEN** the 1-year time-weighted return is +8.40% and the benchmark return +10.15%
- **THEN** the lead card reads that the portfolio is behind the benchmark by 1.75 pp, shows "+8.40% vs +10.15%" and names the benchmark.

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured
- **THEN** the lead card shows the time-weighted return without a comparison and states how to set a benchmark, and the other parts are shown.

#### Scenario: No trades
- **WHEN** the file contains no trade
- **THEN** the Overview shows the securities value, the largest exposures and the data quality line, and states that there is no performance yet.

### Requirement: Chip column keeps row height
A row of the Performance tables with signals SHALL show one chip with the number of signals at the end of its name
cell, so that a row with a chip has the same height as a row without and needs no column of its own. The chip
SHALL lead to the first signal in the Review section and name the signal kinds in its title. No chip label SHALL be
cut.

#### Scenario: Row with three signals
- **WHEN** an instrument fires three signal kinds
- **THEN** its row shows one chip "3 signals" with the three kinds in its title, has the height of the other rows, and the Review view lists all three.

## ADDED Requirements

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
