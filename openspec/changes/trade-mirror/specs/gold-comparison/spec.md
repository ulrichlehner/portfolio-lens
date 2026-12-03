## MODIFIED Requirements

### Requirement: Portfolio against gold
For each period with a benchmark comparison and gold prices, Lens SHALL compare the portfolio with gold on the same
basis as the benchmark: the same buys, sales and dividends mirrored into one gold account at the gold price of each
day, from the same comparison start, before taxes, and after taxes at the same tax rate as if sold on the valuation
date.

#### Scenario: Ahead of gold
- **WHEN** the compared instruments earned 6,900 before taxes on 70,000 and the same money in gold would have earned 4,900
- **THEN** the portfolio is ahead of gold by 2,000 before taxes, and the after-tax figure applies the rate to both sides.

#### Scenario: Same start as the benchmark
- **WHEN** the comparison since the first trade starts on 2020-01-02
- **THEN** gold is compared from 2020-01-02 as well, with the same cash flows as the benchmark.
