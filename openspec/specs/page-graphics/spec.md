# page-graphics Specification

## Purpose

Shows the figures of the Lens page as charts where a chart makes sizes, signs and distances to a threshold easier to
read than a number, using only data the page already has, and keeps every figure readable as text.

## Requirements

### Requirement: Charts use data the page has
Every chart SHALL be drawn from figures the page already shows or embeds. Charts SHALL NOT need new requests,
calculations of new measures, settings or status file fields.

#### Scenario: Same figures
- **WHEN** a chart and its text equivalent are shown for the same subject
- **THEN** both show the same values, rounded the same way.

### Requirement: Text equivalent
Every chart SHALL have a text equivalent that states its values, and the values a reader needs to compare SHALL stay
visible as text next to the chart. A chart SHALL be exposed to assistive technology as one image with that text.

#### Scenario: Screen reader
- **WHEN** a screen reader reaches the chart of a behind benchmark signal
- **THEN** it reads the windows, the gap of each window in percentage points and the threshold.

### Requirement: Signs, direction and marks besides colour
Charts SHALL show positive and negative values on opposite sides of a visible zero line and with their sign in the
text, so that they are distinguishable without colour. Thresholds SHALL be drawn as a dashed line and benchmark
values as a dot, each named in a legend or the text equivalent.

#### Scenario: Negative contribution
- **WHEN** a contribution is negative
- **THEN** its bar extends to the left of the zero line and its value is shown with a minus sign, in the light and the dark theme.

### Requirement: Charts without scripts
Charts of the default period and of the Review view SHALL be rendered on the server and SHALL be complete without
scripts. Charts of the other periods SHALL be built by the script from data embedded in the page. Charts that depend
on the period SHALL follow the selected period like the rest of the Performance and Overview figures.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** every chart of the 1-year period and of the Review view is shown.

#### Scenario: Another period
- **WHEN** the user selects 2 years with scripts enabled
- **THEN** the value bridge, the contribution bars and the Overview charts show the 2-year figures.

### Requirement: Charts keep the layout stable
Charts SHALL NOT change the position or width of table columns or the height of rows when the period, the sort
or the view changes. Bars in tables SHALL be scaled to the largest absolute value of that column in that period.

#### Scenario: Period switch
- **WHEN** the user switches the Performance view from 1 year to 3 years
- **THEN** the contribution bars are redrawn on the 3-year scale and no column or row moves.

### Requirement: Chart colours
Charts SHALL use data colour tokens with a light and a dark value, one for positive values (green), one for negative
values (red), one for the benchmark, one for shares, one for costs and the existing exposure colours, and SHALL NOT
use the accent colour. Within one view a colour SHALL have one meaning: the colours for positive and negative values
SHALL be used only for the sign of a value. Controls SHALL NOT use the data colours.

#### Scenario: Dark theme
- **WHEN** the page is shown in the dark theme
- **THEN** every chart uses the dark values of the data colour tokens.

#### Scenario: Shares in the Review view
- **WHEN** the Review view shows a gain bar and a company held directly and through funds
- **THEN** the gain bar uses the positive colour and the shares use the share colour, so no colour stands for two things.

#### Scenario: Gain matches the lead card
- **WHEN** the Overview shows a positive contribution bar and a lead card that is ahead
- **THEN** the bar and the verdict are both green.

### Requirement: Overview charts
The Overview view SHALL show the money excess against the benchmark and the largest contributors as bars on both
sides of a zero line, each value next to its bar; the portfolio and benchmark return of every available period as
paired bars; the largest company exposures as bars with their share; and the coverage bar in small.

#### Scenario: Contributors
- **WHEN** the Overview view is shown with a 1-year period that has positive and negative contributors
- **THEN** the positive contributors are bars to the right and the negative ones bars to the left of one zero line, on one scale, each with its amount.

#### Scenario: Returns per period
- **WHEN** the year-to-date, 1-year and since-first-trade periods are available and the 3-year period is not
- **THEN** the chart shows a portfolio and a benchmark bar for each of the three periods on one scale with a zero line, each labelled with its return, and names the 3-year period as not available.

### Requirement: Performance charts
The Performance view SHALL show the value bridge as a waterfall from zero, each step starting where the previous
one ended, with the performance-driven change and the change in value as subtotal bars and net deposits set apart.
The instrument table SHALL show the money contribution as a bar on both sides of a visible zero line in its own
column, next to the amount.

#### Scenario: Waterfall adds up
- **WHEN** the value bridge of a period is shown as a waterfall
- **THEN** each step starts where the previous one ended, and the change in value bar ends where the last step ends.

#### Scenario: No benchmark
- **WHEN** no benchmark is configured
- **THEN** the instrument table shows the contribution bars and no benchmark mark.

### Requirement: Key figure tiles
The key figures of Overview, Performance, Funds and Data quality SHALL use one tile style: a label, the figure and
at most one line of context.

#### Scenario: Funds figures
- **WHEN** the Funds view is shown
- **THEN** its key figures are shown as tiles in the style of the Overview tiles.

### Requirement: Growth chart
A growth chart SHALL draw one line per series from 100 at the period opening, linking the month intervals, with the
portfolio line strongest, a horizontal line at 100 and the opening and closing dates on the axis. Lines SHALL differ by
colour and by stroke (solid portfolio, dashed benchmark, dotted gold), and a legend SHALL name each.

#### Scenario: Without colour
- **WHEN** the chart is seen without colour
- **THEN** the portfolio, the benchmark and gold are told apart by their strokes and the labels at their ends.

### Requirement: Line colours
Charts SHALL use the data colour `--c-port` for the portfolio line, `--c-bench` for the benchmark and `--c-gold` for
gold, each with a light and a dark value and 3:1 contrast against the card surfaces it is drawn on, including the
state tints. The colours for positive and negative values SHALL NOT be used for these lines.

#### Scenario: On a state tint
- **WHEN** the growth chart is drawn in a lead card on `--good-bg` in the dark theme
- **THEN** each line keeps 3:1 against that tint.
