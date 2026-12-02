## ADDED Requirements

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
percentage points, after taxes when the table is after taxes, with gold named. Without gold the line SHALL be left out.

#### Scenario: Behind gold
- **WHEN** the portfolio is ahead of the benchmark but behind gold after taxes
- **THEN** the verdict and the card's state follow the benchmark, and the gold line says "Behind gold" with its marker in the bad colour.
