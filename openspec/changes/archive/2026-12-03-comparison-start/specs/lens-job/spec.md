## MODIFIED Requirements

### Requirement: Performance and benchmark status
The status file SHALL contain a `performance` object with the state and the available periods, identified as
`ytd`, `1y`, `2y`, `3y`, `5y`, `10y` and `max`, and a `benchmark` object with the state, the reason when
unavailable and the dates of the first and the last cached price. Neither SHALL contain amounts, returns, holdings,
the benchmark ISIN or its name.

#### Scenario: Benchmark unavailable
- **WHEN** a run could not obtain benchmark prices and has none cached
- **THEN** the status file reports the benchmark as unavailable with the reason and the run result is `written`.

#### Scenario: No benchmark configured
- **WHEN** `LENS_BENCHMARK` is not set
- **THEN** the status file reports the benchmark state as not configured.

#### Scenario: Benchmark prices cached
- **WHEN** the cached benchmark prices run from 2020-01-02 to 2026-12-02
- **THEN** the `benchmark` object has `firstPriceDate` 2020-01-02 and `lastPriceDate` 2026-12-02.

#### Scenario: Young portfolio
- **WHEN** the first trade was two and a half years ago
- **THEN** `performance.periods` lists `ytd`, `1y`, `2y` and `max`.
