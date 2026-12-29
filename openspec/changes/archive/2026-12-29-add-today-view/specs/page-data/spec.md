## ADDED Requirements

### Requirement: Figures of today
The page data SHALL carry, as an additive schema version, for the held funds and shares without cash: the value, the
last price day, the gain, opening value and money added per period up to the valuation date, the parts of the gain since
the first trade, the return a year or the reason it is missing, the value and the money put in per day of the series,
and per holding its change of the last price day and its cost. It SHALL send no provider request for them.

#### Scenario: Old benchmark prices
- **WHEN** the newest benchmark price is two weeks older than the holdings valuation date
- **THEN** these figures still run to the valuation date.

#### Scenario: Performance not available
- **WHEN** PP cannot deliver the performance data
- **THEN** the page data still holds the value and the prices of the holdings, and marks the other figures as missing.
