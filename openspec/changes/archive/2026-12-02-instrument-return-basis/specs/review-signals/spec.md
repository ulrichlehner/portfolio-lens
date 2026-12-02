## MODIFIED Requirements

### Requirement: Behind the portfolio
An instrument SHALL fire `behind-portfolio` when its time-weighted return is below the portfolio's return before
taxes in at least 2 of the periods 1 year, 3 years and since the first trade in which the instrument was held for the
whole period. The portfolio's return before taxes SHALL be the one linked from the monthly intervals when benchmark
prices exist, else the period's return with its taxes added back over its average capital. A holding window counts as
the whole period when it starts at most 7 days after the period opens and ends at the closing date.

#### Scenario: Held for two full periods
- **WHEN** an instrument held for 5 years returned 3 % over 1 year and 10 % over 3 years, and the portfolio returned 8 % and 21 %
- **THEN** it fires `behind-portfolio` in 2 periods.

#### Scenario: Bought during the period
- **WHEN** an instrument was first bought 2 years before the valuation date
- **THEN** only the 1-year period counts for it and it does not fire.

#### Scenario: Same basis
- **WHEN** an instrument returned 7.0 % and the portfolio 6.5 % after taxes of 150 on an opening value of 10,000 without deposits
- **THEN** the portfolio's return before taxes is 8.0 % and the instrument is behind it in that period.
