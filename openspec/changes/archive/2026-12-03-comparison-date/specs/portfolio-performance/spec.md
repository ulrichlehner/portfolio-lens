## MODIFIED Requirements

### Requirement: Fixed periods
Lens SHALL evaluate the periods year to date, 1 year, 2 years, 3 years, 5 years, 10 years and since the first
trade, each ending at the comparison date (see the benchmark comparison), which is the holdings valuation date
unless a benchmark's newest price is earlier. A period SHALL open at the end of the day before its start. A
period that would start before the first trade SHALL be reported as not available, except the period since the
first trade.

#### Scenario: Year to date
- **WHEN** the holdings valuation date is 2026-05-20 and the comparison date is the same day
- **THEN** the year-to-date period has the opening date 2025-12-31 and the closing date 2026-05-20.

#### Scenario: Benchmark prices end the day before
- **WHEN** the holdings valuation date is 2026-05-20 and the newest benchmark price is from 2026-05-19
- **THEN** every period closes on 2026-05-19, and the 1-year period opens on 2025-05-19.

#### Scenario: Portfolio younger than three years
- **WHEN** the first trade in the file started on 2024-09-02 and the valuation date is 2026-05-20
- **THEN** the 1-year period is available, the 2-year, 3-year, 5-year and 10-year periods are reported as not available, and the period since the first trade opens on 2024-09-01.

#### Scenario: File without trades
- **WHEN** the file contains no trade
- **THEN** no period is evaluated and the performance state is reported as having no trades.

#### Scenario: Five years
- **WHEN** the valuation date is 2026-05-20 and the first trade was in 2018
- **THEN** the 5-year period opens on 2021-05-20 and the 10-year period is reported as not available.
