## ADDED Requirements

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
