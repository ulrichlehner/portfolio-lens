# new-page Specification

## Purpose
The new page: a static app that shows the page data for people without a finance background, one view at a time,
without layout shifts.

## Requirements

### Requirement: Self-contained preview page
A run that writes `index.html` SHALL also write `lens-next.html`: one HTML file with its scripts, styles, fonts and the
page data inside, that loads nothing from the internet. `index.html` SHALL not change.

#### Scenario: Opened from disk
- **WHEN** `lens-next.html` is opened from the file system without a network
- **THEN** the "How am I doing?" view shows the figures of the page data.

#### Scenario: No web build
- **WHEN** Lens runs from a build without the web app
- **THEN** it writes `index.html` and `lens-data.json` as before, writes no `lens-next.html` and logs why.

### Requirement: Page shell
The page SHALL show the five views in this order: "How am I doing?", "What drove it?", "What do I own?", "Is my
approach worth it?", "Try it". A view that is not built yet SHALL be marked as coming and not open. The page SHALL
offer a theme switch with dark, automatic and light, where automatic follows the system, and SHALL keep the choice.

#### Scenario: Theme
- **WHEN** a person picks dark
- **THEN** the page turns dark and stays dark after a reload, whatever the system setting.

### Requirement: Benchmark by name
The page SHALL name the benchmark by its name from the page data wherever it compares, never as "the benchmark"
alone.

#### Scenario: Headline
- **WHEN** the portfolio is behind its benchmark
- **THEN** the sentence under the headline names the benchmark fund.

### Requirement: How am I doing?
The first view SHALL show for the chosen period: the gap to the benchmark in euros before taxes as the headline, the
gap per year, its level (within the usual ups and downs or a clear gap), how €100 grew for the portfolio, the
benchmark and gold, the value today, the return, the gap after taxes, the holdings with the largest effect on the gap,
and the first three signals.

#### Scenario: Behind the benchmark
- **WHEN** the page data shows a gap of −2,065.59 EUR before taxes for a period
- **THEN** the headline reads "You're behind by" with "€2,065.59" in the colour for bad, and the level matches the gap level of that period.

#### Scenario: Period change
- **WHEN** a person picks another period
- **THEN** every figure of the view changes to that period and nothing on the page moves.

### Requirement: Chart readability
Every chart SHALL have labelled axes with round tick values, a legend that names each series (the benchmark by its
name), end labels with values, and a readout for a point that works with the mouse, touch and keyboard.

#### Scenario: Keyboard readout
- **WHEN** a person focuses the growth chart and presses the left arrow
- **THEN** the readout shows the month before with the value of each series.

### Requirement: No layout shifts
Loading the page, changing the period, changing the theme and reading a chart point SHALL not shift content.

#### Scenario: Measured
- **WHEN** the browser test loads the page and changes period and theme
- **THEN** the cumulative layout shift is 0.

### Requirement: Design tokens
Colours, radii and shadows SHALL come from the token file, each with a light and a dark value. Chart colours SHALL be
for data only, and the accent SHALL never be data. Text SHALL keep a contrast of at least 4.5:1 on its surface.

#### Scenario: Accessibility check
- **WHEN** the browser test runs axe-core on the view in light and dark
- **THEN** it finds no violation.
