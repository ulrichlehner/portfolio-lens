## ADDED Requirements

### Requirement: Portfolio read up to the comparison date
Lens SHALL read the portfolio's returns from PP for periods and intervals that close on the comparison date, so that
no portfolio return compared with a yardstick includes a day the yardstick does not.

#### Scenario: Requests close on the comparison date
- **WHEN** the comparison date is 2026-12-02 and the valuation date 2026-12-03
- **THEN** every performance request to PP for periods and monthly intervals closes on 2026-12-02 or earlier.

### Requirement: Comparison date
Lens SHALL end the portfolio and every yardstick it is compared with on the same day, the comparison date: the
earliest of the holdings valuation date, the newest benchmark price day and, when gold is compared, the newest gold
price day. A yardstick whose newest price is more than 7 days before the valuation date SHALL NOT count.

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
- **WHEN** the newest benchmark price is from 2026-12-02 and the newest gold price is ten days older than the valuation date
- **THEN** the comparison date is 2026-12-02 and gold is not compared.

#### Scenario: Open lots
- **WHEN** the comparison date is earlier than the valuation date
- **THEN** open lots are still compared up to the valuation date, because PP reports their current value only for that date.
