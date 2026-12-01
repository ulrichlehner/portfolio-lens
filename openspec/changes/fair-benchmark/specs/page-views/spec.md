## MODIFIED Requirements

### Requirement: Overview content
The Overview view SHALL open with a lead card that states whether the portfolio is ahead of or behind the
benchmark in the selected period before taxes, the difference in money, both returns on the same money, the basis
"before taxes, after fees" and the benchmark's name. Then it
SHALL show what lifts and drags against the benchmark, the returns per period, the largest contributors, the first
five signals, the five largest company exposures and the data quality line. Each part SHALL lead to its view. It
SHALL use only data the page has.

#### Scenario: Behind the benchmark
- **WHEN** the comparison before taxes of the 1-year period is behind by 500 with +9.86% against +10.57% on the same money
- **THEN** the lead card reads "Behind the benchmark by EUR 500 before taxes", shows "+9.86% vs +10.57% on the same money and dates, before taxes, after fees" and names the benchmark.

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured
- **THEN** the lead card shows the time-weighted return without a comparison and states how to set a benchmark, and the other parts are shown.

#### Scenario: No trades
- **WHEN** the file contains no trade
- **THEN** the Overview shows the securities value, the largest exposures and the data quality line, and states that there is no performance yet.
