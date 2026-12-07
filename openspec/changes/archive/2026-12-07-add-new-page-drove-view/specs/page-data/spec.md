## ADDED Requirements

### Requirement: Gap per stretch
For each period with a benchmark comparison, the page data SHALL give the gap before taxes of each stretch: quarters
for periods of a year or less, calendar years otherwise, the first and last cut to the period. Each stretch SHALL
carry its dates and whether it is partial. Without a benchmark the stretches SHALL be empty.

#### Scenario: One year
- **WHEN** a run compares the last 12 months with the benchmark
- **THEN** that period has stretches of up to five quarters, cut to the window, each with its gap in euros.
