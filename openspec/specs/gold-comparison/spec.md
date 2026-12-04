# gold-comparison Specification

## Purpose
Gold as a second yardstick next to the benchmark: the `LENS_GOLD` setting, its prices and cache, the comparison of
the portfolio with gold before and after taxes, and its state in `status.json`.

## Requirements

### Requirement: Gold setting
Lens SHALL read gold from the setting `LENS_GOLD` as an ISIN of an exchange-traded gold product. Without the setting it
SHALL use Xetra-Gold, `DE000A0S9GB0`; with `none` it SHALL make no gold request and show no gold. Any other value that
is not an ISIN SHALL be a configuration error. Gold SHALL need the provider key, the local storage confirmation and
a benchmark; without a benchmark Lens SHALL make no gold request.

#### Scenario: Default gold
- **WHEN** `LENS_GOLD` is not set, and the provider key and the local storage confirmation are set
- **THEN** the run loads the prices of `DE000A0S9GB0` and the lead card compares the portfolio with gold.

#### Scenario: Gold turned off
- **WHEN** `LENS_GOLD` is `none`
- **THEN** the run makes no gold request, and the lead card and its chart show no gold.

### Requirement: Gold prices
Lens SHALL load, cache, convert and refresh gold prices like the benchmark prices, in a cache file of their own in
`LENS_CACHE_DIR`, so that gold and the benchmark do not replace each other's prices. Gold requests SHALL count against
`LENS_REQUEST_BUDGET`, and a gold failure SHALL NOT fail the run.

#### Scenario: Both cached
- **WHEN** a run has loaded the prices of the benchmark and of gold
- **THEN** the next run reads both from the cache and requests only the days that are missing.

#### Scenario: Gold unavailable
- **WHEN** the provider has no prices for the gold ISIN
- **THEN** the run succeeds, the page shows the benchmark comparison without gold, and `status.json` names the reason.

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

### Requirement: Gold in the status file
`status.json` SHALL have a `gold` object with the state, the reason when gold is not usable, the oldest and the
newest price day, and SHALL NOT contain the ISIN, amounts or returns.

#### Scenario: Gold turned off
- **WHEN** `LENS_GOLD` is `none`
- **THEN** the `gold` object has the state `not-configured`, the same states as `benchmark`.

#### Scenario: Gold prices cached
- **WHEN** the cached gold prices run from 2020-01-02 to 2026-12-02
- **THEN** the `gold` object has `firstPriceDate` 2020-01-02 and `lastPriceDate` 2026-12-02.
