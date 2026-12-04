# strategy-check Specification

## Purpose
The Strategy view: whether the chosen way of investing did better than the same money in the benchmark after taxes,
what it costs, whether its excess can be told from luck, and the cost and break-even of actions per position.
It states measurements and conditions, never recommendations.

## Requirements

### Requirement: Cost of activity
The Strategy view SHALL show the yearly cost of activity, in money and as a share of today's securities value: fees
and the portfolio's extra taxes against the benchmark per year since the first trade, and the running costs of the
held funds above the benchmark's at today's values, each part named. Extra taxes below zero SHALL lower the cost.

#### Scenario: Three parts
- **WHEN** over 4 years fees of 400 and extra taxes of 2,000 against the benchmark occurred, funds worth 50,000 today cost 0.2% a year more than the benchmark, and the securities are worth 80,000 today
- **THEN** the cost of activity is 700 a year, 0.88% of the securities value, with fees 100, taxes 500 and running costs 100.

### Requirement: Evidence against luck
The view SHALL show the excess before taxes for each complete calendar year, linked from the monthly returns, and
the risk-adjusted comparison of the benchmark comparison: mean excess, tracking error, information ratio, beta,
alpha and the years needed. It SHALL say whether the excess is consistent with luck or distinguishable from it at
the 95% level, and that the history is too short below 36 months.

#### Scenario: Small steady excess
- **WHEN** 60 monthly excess returns have an annualized mean of +0.4% and a tracking error of 3%
- **THEN** the information ratio is 0.13, about 216 years would be needed, and the view says the excess is consistent with luck.

#### Scenario: Short history
- **WHEN** the first trade was 20 months ago
- **THEN** the view shows the calendar years it has and says that at least 36 months are needed for the measures.

### Requirement: Evidence against luck for alpha
The view SHALL also say whether alpha is consistent with luck or distinguishable from it at the 95% level, measured
against the residual risk, with the years needed to tell alpha from zero.

#### Scenario: Alpha consistent with luck
- **WHEN** 60 monthly returns give an annualized alpha of +0.6% and a residual risk of 2%
- **THEN** the appraisal ratio is 0.3, about 43 years would be needed, and the view says alpha is consistent with luck.

#### Scenario: Excess from exposure only
- **WHEN** the portfolio holds a constant 20% in cash at zero return and 80% in the benchmark for 60 months
- **THEN** the view states the verdict on the excess as before, and leaves out the sentence on alpha, because beta is 0.8, alpha is zero and the residual risk is zero.

### Requirement: Hurdle
The view SHALL show per year, as shares of the securities value, the chain from the excess before costs to the
excess after taxes: the mean excess before taxes plus fees and running costs, then fees, running costs, the excess
before taxes, the extra taxes and the excess after taxes, without calling any of them good or bad.

#### Scenario: Excess before costs
- **WHEN** the mean excess before taxes is +0.6% a year, fees are 0.125%, running costs 0.125% and extra taxes 0.25%
- **THEN** the chain reads +0.85% before costs, +0.6% before taxes and +0.35% after taxes.

### Requirement: Keep or switch a fund
For each held fund, in one table, the view SHALL show the tax a sale today would cost, less tax already paid on the
fund's deemed income, the yearly running-cost difference to the benchmark, and for 5 and 10 years the break-even:
the yearly excess after the fund's costs at which keeping and switching end equal, both sides selling at the end.
The benchmark return assumed SHALL be the middle return of the cost drag, else 0%, and SHALL be named.

#### Scenario: Break-even
- **WHEN** a fund worth 20,000 has unrealized gains of 4,000, the rate is 25%, its TER is 0.6%, the benchmark's 0.2%, and the middle return is 6% a year
- **THEN** a switch costs 1,000 in tax now and saves 0.4% a year, and keeping does better unless the fund trails the benchmark by more than about 0.27% a year over 5 years and 0.24% a year over 10 years.

#### Scenario: Flat benchmark
- **WHEN** the same fund is shown and the middle return is 0% a year
- **THEN** the break-even is 0.00% for 5 and for 10 years, because keeping only postpones the tax.

#### Scenario: No return range
- **WHEN** the benchmark's history is too short for the range of returns
- **THEN** the break-even assumes a benchmark return of 0% and the view says so.

#### Scenario: Tax prepaid on deemed income
- **WHEN** a fund has unrealized gains of 1,000 at a rate of 27.5% and paid 150 of tax on deemed income without a sale or dividend
- **THEN** a switch costs 125 in tax now.

#### Scenario: No gain to tax
- **WHEN** a fund has no unrealized gain
- **THEN** a switch costs no tax now and the break-even is 0.00% for 5 and for 10 years.

### Requirement: Sell a position
For each open position, in one table, the view SHALL show which lots a sale would close in FIFO order, the realized
gain, the tax at the rate, and the open lots of other positions at a loss whose losses could offset it.

#### Scenario: Gain and offsetting losses
- **WHEN** a sale of a position would realize a gain of 3,000 and another position has open lots at a loss of 800
- **THEN** the view shows the tax on 3,000 and names the lots worth 800 of losses, as facts.

### Requirement: Cost drag
For each fund with a known TER the view SHALL project its yearly running costs over 5 and 10 years at a low, a middle and a high return
taken from the benchmark's rolling 5-year returns, naming that source and that it is no forecast.

#### Scenario: Range named
- **WHEN** the cost drag is shown
- **THEN** each projection names the return it assumes and its source in the benchmark's history.

### Requirement: Measurements and conditions only
Every text of the view SHALL be a measurement, a condition or an explanation. It SHALL NOT recommend an action or
rate an investment, and it SHALL state once that it gives no recommendation.

#### Scenario: Wording
- **WHEN** the view's texts are checked against the list of recommendation words
- **THEN** none is found.

### Requirement: Risk budget
With benchmark prices, the view SHALL show a card "Risk budget" over the period since the first trade, from the
comparison start when there is one, with the rows largest drop, tracking error and largest single company. Each row
SHALL show the portfolio's value, the benchmark's value and the user's limit, or "not set" without one. A value above
its limit SHALL show in the bad colour with a mark and "above your limit". The card SHALL state measurements and
conditions only.

#### Scenario: Above the limit
- **WHEN** the largest drop is 20.00% and `LENS_LIMIT_DRAWDOWN` is 15
- **THEN** the row shows the limit 15.00% and the portfolio's value in the bad colour with a mark and "above your limit".

#### Scenario: Within the limit
- **WHEN** the tracking error is 3.10% and `LENS_LIMIT_TRACKING_ERROR` is 5
- **THEN** the row shows the limit 5.00% and the portfolio's value without a mark.

#### Scenario: No limit set
- **WHEN** `LENS_LIMIT_COMPANY` is not set and the largest company share is 6.20%
- **THEN** the row shows the company's name, 6.20% labelled approximate, the benchmark's largest weight, and "not set".

#### Scenario: No benchmark
- **WHEN** no benchmark is configured
- **THEN** the card is not shown.

### Requirement: Risk budget measures
The largest drop SHALL be the largest fall from a previous high of the growth before taxes linked from the monthly
interval returns, on the same dates for both sides. The tracking error SHALL be that of the risk-adjusted comparison,
zero for the benchmark. The largest single company SHALL be the largest company share through the look-through,
labelled approximate, and for the benchmark the largest weight in its fund's composition.

#### Scenario: Largest drop on the same dates
- **WHEN** the portfolio's growth is 100, 110, 88 and 95 at four interval ends, and the benchmark's prices on those dates are 100, 105, 90 and 98
- **THEN** the row shows a largest drop of 20.00% for the portfolio and 14.29% for the benchmark.

#### Scenario: Short history
- **WHEN** the first trade was 20 months ago
- **THEN** the tracking error row says that at least 36 months are needed, and the other rows are shown.

#### Scenario: Benchmark without a composition
- **WHEN** the provider has no composition for the benchmark fund
- **THEN** the benchmark's cell of the company row says that no composition is available.
