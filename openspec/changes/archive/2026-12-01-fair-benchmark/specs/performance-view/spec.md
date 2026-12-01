## MODIFIED Requirements

### Requirement: Performance summary
The section SHALL open with the selected period's time-weighted return, money-weighted return and the
performance-driven change in money, and, when a benchmark is available, the benchmark return and the excess in
percentage points. The benchmark SHALL be named with its name or identifier. The portfolio figures SHALL state that
they are after taxes and fees and the benchmark figure that it is a price return before taxes.

#### Scenario: Without benchmark
- **WHEN** no benchmark is configured
- **THEN** the summary shows the portfolio returns and states how to set a benchmark, without an empty benchmark figure.

#### Scenario: Benchmark named
- **WHEN** the default benchmark is used
- **THEN** the benchmark figure names it with its identifier IE00BK5BQT80 and says that it is a price return.

#### Scenario: Basis named
- **WHEN** the benchmark return and the excess are shown
- **THEN** the time-weighted return reads "after taxes and fees", the benchmark return "price, before taxes", and the excess hint refers to the lead card for the comparison before taxes.
