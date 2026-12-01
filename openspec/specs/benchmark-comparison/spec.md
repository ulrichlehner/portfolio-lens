# benchmark-comparison Specification

## Purpose

Compares the portfolio, each instrument and each open lot with a broad market benchmark whose prices come from
the provider, independent of what the portfolio holds.

## Requirements

### Requirement: Benchmark setting
Lens SHALL read the benchmark from the setting `LENS_BENCHMARK` as an ISIN. Without the setting, Lens SHALL use the
default benchmark `IE00BK5BQT80`. The value `none`, in any letter case, SHALL turn the benchmark off: no benchmark
SHALL be used and no benchmark request SHALL be made. Any other value that is not a well-formed ISIN SHALL be a
configuration error naming the setting.

#### Scenario: No benchmark configured
- **WHEN** `LENS_BENCHMARK` is not set, and the provider key and the local storage confirmation are set
- **THEN** the run compares the portfolio with the default benchmark `IE00BK5BQT80`.

#### Scenario: Benchmark turned off
- **WHEN** `LENS_BENCHMARK` is `none`
- **THEN** the run makes no benchmark request and the page states that a benchmark can be set with `LENS_BENCHMARK`.

#### Scenario: Malformed ISIN
- **WHEN** `LENS_BENCHMARK` is `ACWI`
- **THEN** the run stops with a configuration error naming `LENS_BENCHMARK`.

### Requirement: Provider conditions for benchmark prices
Benchmark prices SHALL be requested only with a configured provider key and the local storage confirmation set
to `true`, SHALL count against the request budget, and SHALL be deleted with the other provider data when the
confirmation is turned off. A request SHALL contain only the benchmark identifier and dates.

#### Scenario: Confirmation off
- **WHEN** a benchmark and a key are configured and the local storage confirmation is off
- **THEN** no benchmark request is made, cached benchmark prices are deleted and the page states that the benchmark needs the confirmation.

### Requirement: Benchmark price cache
Lens SHALL keep the benchmark's daily prices and exchange rates in the cache directory and SHALL request only
the most recent days not yet cached, at most once per calendar day. A change of the benchmark ISIN or of the reporting currency SHALL
discard the cached series.

#### Scenario: Second run on the same day
- **WHEN** a run already fetched the benchmark prices today
- **THEN** the next run that day makes no benchmark request and uses the cache.

#### Scenario: Benchmark changed
- **WHEN** `LENS_BENCHMARK` changes to another ISIN
- **THEN** the cached series of the previous ISIN is discarded and the full history of the new one is requested.

### Requirement: Prices in the reporting currency
Benchmark returns SHALL be computed from prices in the reporting currency. When the provider's prices are in
another currency, they SHALL be converted with the provider's daily exchange rate of the same day. When the
price currency cannot be determined, the benchmark SHALL be reported as unavailable with that reason.

#### Scenario: Unknown price currency
- **WHEN** the provider does not state the currency of the benchmark prices
- **THEN** no benchmark return is shown and the page and status file give the unknown currency as the reason.

### Requirement: Benchmark return for a window
The benchmark return between two dates SHALL be the ratio of the last price on or before the closing date to the
last price on or before the opening date, less one. When no price exists on or before the opening date, or the
last price is more than 7 days older than the date it stands for, the return SHALL be undefined.

#### Scenario: Weekend opening date
- **WHEN** the opening date is a Sunday and the last price before it is from Friday
- **THEN** the Friday price is used.

#### Scenario: Window before the price history
- **WHEN** a window opens before the first available benchmark price
- **THEN** the benchmark return for that window is undefined and shown as not available.

### Requirement: Portfolio against the benchmark
For each available period Lens SHALL compare the portfolio's time-weighted return with the benchmark return over
the same period and SHALL report the difference in percentage points.

#### Scenario: Portfolio ahead
- **WHEN** the portfolio's 1-year time-weighted return is 9.0 % and the benchmark's is 7.5 %
- **THEN** the 1-year excess is +1.5 percentage points.

### Requirement: Instrument against the benchmark
For each instrument and period Lens SHALL report the benchmark return over the instrument's holding window and
the excess return. It SHALL also report the instrument's money contribution less the money the benchmark would
have earned on the same capital over the same lot windows.

#### Scenario: Position bought during the period
- **WHEN** an instrument was bought on 2026-02-10 and the period is year to date
- **THEN** its benchmark return is taken from 2026-02-09 to the closing date, not from the start of the year.

#### Scenario: Money excess
- **WHEN** a position's money contribution is 300 and the same capital in the benchmark over the same lot windows would have earned 450
- **THEN** its money excess is -150.

### Requirement: Open lots against the benchmark
For each open lot Lens SHALL compare the lot's result since its purchase with the same entry amount invested in
the benchmark on the purchase day. Lots held for less than 30 days SHALL be marked as short holdings.

#### Scenario: Lot behind the benchmark
- **WHEN** an open lot was bought for 1,000, is worth 1,140 and the benchmark rose 31 % since the purchase day
- **THEN** the lot shows +14 % against +31 % and a difference of -170 in money.

### Requirement: Total return caveat
The page SHALL state that the benchmark is measured by price only, so a distributing ETF understates its return,
and that an accumulating ETF is recommended.

#### Scenario: Benchmark shown
- **WHEN** a benchmark return is shown
- **THEN** the explanation of the benchmark states the price-only measurement and the recommendation.

### Requirement: Benchmark failures do not fail the run
A failed, refused or budget-blocked benchmark request SHALL NOT fail the run. The page SHALL be written with the
cached prices if they cover the periods, otherwise without benchmark figures, and the reason SHALL be shown.

#### Scenario: Provider unreachable
- **WHEN** the benchmark request fails and cached prices end three days ago
- **THEN** the page uses the cached prices, names the date of the last benchmark price and the run succeeds.
