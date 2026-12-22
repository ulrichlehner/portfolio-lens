## MODIFIED Requirements

### Requirement: Comparison date
Lens SHALL end the portfolio and every yardstick it is compared with on the same day, the comparison date: the
earliest of the holdings valuation date, the newest day with a benchmark price in the reporting currency and, when
gold is compared, the newest such day of gold. The benchmark SHALL count however old its newest price is. Gold whose
newest price is more than 7 days before the benchmark's SHALL NOT count and SHALL NOT be compared.

#### Scenario: Run during the day
- **WHEN** a run on 2026-12-03 finds the newest benchmark and gold prices on 2026-12-02
- **THEN** the portfolio, the benchmark and gold are all compared up to 2026-12-02, and the portfolio's move on 2026-12-03 is not part of any comparison.

#### Scenario: Prices of the run day available
- **WHEN** the newest benchmark and gold prices are from the valuation date
- **THEN** the comparison date is the valuation date.

#### Scenario: No benchmark prices
- **WHEN** no benchmark is configured or it has no prices
- **THEN** the comparison date is the valuation date.

#### Scenario: Weekend run
- **WHEN** the valuation date is a Sunday and the newest benchmark price is from the Friday before
- **THEN** the comparison date is that Friday.

#### Scenario: Gold behind the benchmark
- **WHEN** the newest benchmark price is from 2026-12-02 and the newest gold price from 2026-12-01
- **THEN** the comparison date is 2026-12-01 for the benchmark and for gold.

#### Scenario: Stale gold does not hold the date back
- **WHEN** the newest benchmark price is from 2026-12-02 and the newest gold price is from 2026-11-23
- **THEN** the comparison date is 2026-12-02 and gold is not compared.

#### Scenario: Open lots
- **WHEN** the comparison date is earlier than the valuation date
- **THEN** open lots are still compared up to the valuation date, because PP reports their current value only for that date.

#### Scenario: Benchmark prices stopped
- **WHEN** the valuation date is 2026-12-22 and the newest benchmark and gold prices are from 2026-12-11
- **THEN** every available period closes on 2026-12-11 and is compared with the benchmark and gold.

#### Scenario: Exchange rates stopped
- **WHEN** the benchmark has prices up to 2026-12-21 and the exchange rates for them end on 2026-12-01
- **THEN** the comparison date is the newest price day that is at most 7 days after 2026-12-01.
