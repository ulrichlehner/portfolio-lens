## MODIFIED Requirements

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

### Requirement: Hurdle
The view SHALL show per year, as shares of the securities value, the chain from the excess before costs to the
excess after taxes: the mean excess before taxes plus fees and running costs, then fees, running costs, the excess
before taxes, the extra taxes and the excess after taxes, without calling any of them good or bad.

#### Scenario: Excess before costs
- **WHEN** the mean excess before taxes is +0.6% a year, fees are 0.125%, running costs 0.125% and extra taxes 0.25%
- **THEN** the chain reads +0.85% before costs, +0.6% before taxes and +0.35% after taxes.
