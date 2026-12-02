## ADDED Requirements

### Requirement: Monthly returns before taxes
With benchmark prices, Lens SHALL read the portfolio's performance from PP for intervals from the first trade to
the valuation date, bounded by the valuation date's day of each month, every 31 December and every period opening.
An interval's return before taxes SHALL be its time-weighted return plus its taxes divided by its average capital,
the opening value plus half the net deposits. A period, a calendar year and a month SHALL link their intervals.

#### Scenario: Taxes added back
- **WHEN** a monthly interval has a time-weighted return of +1.0%, taxes of 50, an opening value of 10,000 and no deposits
- **THEN** its return before taxes is +1.5%.

#### Scenario: Linked period
- **WHEN** a period consists of two intervals with returns before taxes of +1.5% and -0.5%
- **THEN** the period's return before taxes is +0.99%.

#### Scenario: No benchmark
- **WHEN** no benchmark prices are available
- **THEN** Lens makes no monthly requests.

### Requirement: Risk-adjusted comparison
From at least 36 monthly intervals with a benchmark return, Lens SHALL report the annualized mean of the monthly
excess before taxes, the tracking error (standard deviation times the square root of 12), the information ratio,
beta (covariance with the benchmark divided by its variance), annualized alpha with a risk-free rate of zero, and
the years needed to tell the mean from zero at the 95% level, (1.96 / information ratio) squared.

#### Scenario: Excess from more market risk
- **WHEN** every monthly return before taxes is 1.2 times the benchmark's and the benchmark rose
- **THEN** beta is 1.20, alpha is 0.00%, and the page says the excess matches the higher market exposure.

#### Scenario: Short history
- **WHEN** fewer than 36 monthly intervals have a benchmark return
- **THEN** no risk-adjusted figure is shown, and the page says the history is too short.

### Requirement: Excess before and after taxes
Since the first trade and with a tax rate, Lens SHALL show the step from the money excess before taxes to the one
after taxes: the taxes the portfolio paid, the tax a sale today would add for the portfolio and the tax the
benchmark would owe at a sale today. Their difference SHALL be named as the portfolio's extra taxes, negative when
the portfolio owes less.

#### Scenario: Benchmark gains from taxes
- **WHEN** the portfolio is behind by 500 before taxes, paid 900 in taxes, a sale today adds 750, and the benchmark would owe 1,850
- **THEN** the extra taxes are -200 and the portfolio is behind by 300 after taxes.

### Requirement: Benchmark fit
Every period comparison SHALL show the cash share of the portfolio when it is at least 5% of the value, because the
benchmark holds none.

#### Scenario: Cash held
- **WHEN** 8% of the portfolio value is cash at the valuation date
- **THEN** the comparison names a cash share of 8%.

## MODIFIED Requirements

### Requirement: Portfolio against the benchmark
For each available period Lens SHALL compare the portfolio's time-weighted return before taxes with the benchmark
return over the same period, report the difference in percentage points and name the basis as before taxes and
after fees. PP's time-weighted return after taxes SHALL NOT be compared with the benchmark.

#### Scenario: Portfolio ahead
- **WHEN** the portfolio's 1-year return before taxes is 9.0 %, its return after taxes 8.2 % and the benchmark's 7.5 %
- **THEN** the 1-year excess is +1.5 percentage points before taxes.

### Requirement: Instrument against the benchmark
For each instrument and period Lens SHALL report the benchmark return over the instrument's holding window and the
excess return before taxes: the instrument's time-weighted return plus its taxes of the period divided by its average
capital, less the benchmark return. It SHALL also report the money excess before taxes: the money contribution with
its taxes added back, less what the same capital earned in the benchmark over the same lot windows.

#### Scenario: Position bought during the period
- **WHEN** an instrument was bought on 2026-02-10 and the period is year to date
- **THEN** its benchmark return is taken from 2026-02-09 to the closing date, not from the start of the year.

#### Scenario: Excess before taxes
- **WHEN** an instrument's time-weighted return is +6.0% with taxes of 40 on an average capital of 5,000, and the benchmark returned +9.0% over its holding window
- **THEN** its excess return is -2.2 percentage points.

#### Scenario: Money excess
- **WHEN** a position's money contribution is 300 after taxes of 40, and the same capital in the benchmark over the same lot windows would have earned 450
- **THEN** its money excess before taxes is -110.
