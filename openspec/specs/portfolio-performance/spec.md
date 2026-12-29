# portfolio-performance Specification

## Purpose

Reads the performance of the portfolio and of each instrument from Portfolio Performance for fixed periods and
derives returns, money contributions and their reconciliation to the portfolio result.

## Requirements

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

### Requirement: Portfolio return per period
For each available period Lens SHALL read the portfolio's time-weighted return, money-weighted return and value
breakdown from PP in the reporting currency, and SHALL keep a return that PP reports as undefined as
undefined rather than zero.

#### Scenario: Undefined return
- **WHEN** PP reports `irr` as null for the 1-year period
- **THEN** the 1-year money-weighted return is undefined and the time-weighted return is still used.

### Requirement: Instrument performance per period
For each available period Lens SHALL read every instrument PP reports for the period, including instruments sold
during it, with valuation, gains with their currency part, dividends, fees, taxes, money-weighted and
time-weighted return and risk. Gains SHALL be read with taxes and fees excluded from the cost basis.

#### Scenario: Position sold during the period
- **WHEN** an instrument was sold completely in March and the period is year to date
- **THEN** it is included with a closing value of zero and its realized gains, dividends and costs.

### Requirement: Money contribution
The money contribution of an instrument SHALL be its realized and unrealized gains plus its dividends less its
fees and taxes over the period. Its currency part SHALL be the sum of the realized and unrealized currency
components.

#### Scenario: Contribution of a held position
- **WHEN** an instrument has unrealized gains of 400, realized gains of 100, dividends of 50, fees of 10 and taxes of 15
- **THEN** its money contribution is 525.

### Requirement: Reconciliation to the portfolio result
The instrument contributions of a period SHALL be complemented by one "Cash and other" amount, so that together
they equal the portfolio's performance-driven change: the closing value less the opening value and the net
deposits.

#### Scenario: Interest on cash
- **WHEN** the portfolio's performance-driven change is 1,000 and the instrument contributions sum to 960
- **THEN** the "Cash and other" amount is 40.

### Requirement: Short holding windows
An instrument whose holding window within a period is shorter than 30 days SHALL be marked as a short holding.
Annualized returns SHALL be used only for holding windows of at least one year.

#### Scenario: Recent purchase
- **WHEN** an instrument was first bought 12 days before the closing date
- **THEN** it is marked as a short holding and its annualized return is not used.

### Requirement: Holding windows from trades
Lens SHALL read the file's trades per lot and SHALL derive each instrument's holding window within a period from
the lots open during it. When PP reports trade warnings for an instrument, its holding window and lot results
SHALL be marked as incomplete.

#### Scenario: Unreconciled instrument
- **WHEN** the trades response lists a warning for one instrument
- **THEN** that instrument's lot comparisons are marked incomplete and the other instruments are unaffected.

### Requirement: Read-only and tolerant performance reads
Performance and trade reads SHALL use GET requests only and SHALL follow the existing tolerant parsing rules:
unknown fields and enum values SHALL be ignored, and a missing required field SHALL stop the run naming the
endpoint and field.

#### Scenario: Unknown metric group
- **WHEN** an instrument performance item contains a metric group Lens does not know
- **THEN** the group is ignored and the run succeeds.

### Requirement: Performance read only on recalculation
Lens SHALL read performance and trades only when a run recalculates the page, and SHALL request the
time-weighted and risk metrics at most once per period and run.

#### Scenario: Skipped run
- **WHEN** a run finds its inputs unchanged and skips the calculation
- **THEN** it sends no performance or trade request to PP.

### Requirement: Periods up to today
For the figures of today Lens SHALL evaluate the last price day, 1 week, 1 month, year to date, 1 year and the time
since the first trade, each closing on the holdings valuation date, whatever the comparison date is. The last price day
SHALL be the newest day for which holdings that make up at least half of the value have a price of that day or later.

#### Scenario: One price from the weekend
- **WHEN** the valuation date is a Sunday, one holding with 5% of the value has a price of that day and all others have prices of Friday
- **THEN** the last price day is Friday.

### Requirement: Return a year of funds and shares
Lens SHALL compute the internal rate of return of the funds and shares together from their purchases, sales, dividends,
fees and taxes on their dates and today's value. It SHALL give no figure for less than a year of history, with trade
warnings, or without a unique solution, and SHALL keep the reason.

#### Scenario: One purchase
- **WHEN** 1,000 EUR were invested exactly two years of 365 days ago and are worth 1,210 EUR today, without other flows
- **THEN** the return a year is 10%.

#### Scenario: Trade warning
- **WHEN** PP reports a trade warning for one instrument
- **THEN** there is no return a year, and the reason names the incomplete trades.
