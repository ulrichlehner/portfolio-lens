## MODIFIED Requirements

### Requirement: Portfolio against gold
For each period with a benchmark comparison and gold prices, Lens SHALL compare the portfolio with gold on the same
basis as the benchmark: the same money on the same dates, from the same comparison start, before taxes, and after
taxes at the same tax rate as if sold on the valuation date.

#### Scenario: Ahead of gold
- **WHEN** the compared instruments earned 6,900 before taxes on 70,000 and the same money in gold would have earned 4,900
- **THEN** the portfolio is ahead of gold by 2,000 before taxes, and the after-tax figure applies the rate to both sides.

#### Scenario: Same start as the benchmark
- **WHEN** the comparison since the first trade starts on 2020-01-02
- **THEN** gold is compared from 2020-01-02 as well, with the same capital as the benchmark.

### Requirement: Gold in the status file
`status.json` SHALL have a `gold` object with the state, the reason when gold is not usable, the oldest and the
newest price day, and SHALL NOT contain the ISIN, amounts or returns.

#### Scenario: Gold turned off
- **WHEN** `LENS_GOLD` is `none`
- **THEN** the `gold` object has the state `not-configured`, the same states as `benchmark`.

#### Scenario: Gold prices cached
- **WHEN** the cached gold prices run from 2020-01-02 to 2026-12-02
- **THEN** the `gold` object has `firstPriceDate` 2020-01-02 and `lastPriceDate` 2026-12-02.
