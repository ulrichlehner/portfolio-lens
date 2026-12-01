## MODIFIED Requirements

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
