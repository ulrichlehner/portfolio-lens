## ADDED Requirements

### Requirement: Risk budget
With benchmark prices, the view SHALL show a card "Risk budget" over the period since the first trade, from the
comparison start when there is one, with the rows largest drop, tracking error and largest single company. Each row
SHALL show the portfolio's value, the benchmark's value and the user's limit, or "not set" without one. A value above
its limit SHALL show in the bad colour with a mark and "above your limit". The card SHALL state measurements and
conditions only.

#### Scenario: Above the limit
- **WHEN** the largest drop is 20.00% and `LENS_LIMIT_DRAWDOWN` is 15
- **THEN** the row shows the limit 15.00% and the portfolio's value in the bad colour with a mark and "above your limit".

#### Scenario: Within the limit
- **WHEN** the tracking error is 3.10% and `LENS_LIMIT_TRACKING_ERROR` is 5
- **THEN** the row shows the limit 5.00% and the portfolio's value without a mark.

#### Scenario: No limit set
- **WHEN** `LENS_LIMIT_COMPANY` is not set and the largest company share is 6.20%
- **THEN** the row shows the company's name, 6.20% labelled approximate, the benchmark's largest weight, and "not set".

#### Scenario: No benchmark
- **WHEN** no benchmark is configured
- **THEN** the card is not shown.

### Requirement: Risk budget measures
The largest drop SHALL be the largest fall from a previous high of the growth before taxes linked from the monthly
interval returns, on the same dates for both sides. The tracking error SHALL be that of the risk-adjusted comparison,
zero for the benchmark. The largest single company SHALL be the largest company share through the look-through,
labelled approximate, and for the benchmark the largest weight in its fund's composition.

#### Scenario: Largest drop on the same dates
- **WHEN** the portfolio's growth is 100, 110, 88 and 95 at four interval ends, and the benchmark's prices on those dates are 100, 105, 90 and 98
- **THEN** the row shows a largest drop of 20.00% for the portfolio and 14.29% for the benchmark.

#### Scenario: Short history
- **WHEN** the first trade was 20 months ago
- **THEN** the tracking error row says that at least 36 months are needed, and the other rows are shown.

#### Scenario: Benchmark without a composition
- **WHEN** the provider has no composition for the benchmark fund
- **THEN** the benchmark's cell of the company row says that no composition is available.
