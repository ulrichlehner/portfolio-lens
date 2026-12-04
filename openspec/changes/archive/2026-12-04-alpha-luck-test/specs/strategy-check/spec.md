## MODIFIED Requirements

### Requirement: Evidence against luck
The view SHALL show the excess before taxes for each complete calendar year, linked from the monthly returns, and
the risk-adjusted comparison of the benchmark comparison: mean excess, tracking error, information ratio, beta,
alpha and the years needed. It SHALL say whether the excess is consistent with luck or distinguishable from it at
the 95% level, and that the history is too short below 36 months. It SHALL also say whether alpha is consistent
with luck or distinguishable from it at the 95% level, measured against the residual risk, with the years needed to
tell alpha from zero.

#### Scenario: Small steady excess
- **WHEN** 60 monthly excess returns have an annualized mean of +0.4% and a tracking error of 3%
- **THEN** the information ratio is 0.13, about 216 years would be needed, and the view says the excess is consistent with luck.

#### Scenario: Short history
- **WHEN** the first trade was 20 months ago
- **THEN** the view shows the calendar years it has and says that at least 36 months are needed for the measures.

#### Scenario: Alpha consistent with luck
- **WHEN** 60 monthly returns give an annualized alpha of +0.6% and a residual risk of 2%
- **THEN** the appraisal ratio is 0.3, about 43 years would be needed, and the view says alpha is consistent with luck.

#### Scenario: Excess from exposure only
- **WHEN** the portfolio holds a constant 20% in cash at zero return and 80% in the benchmark for 60 months
- **THEN** the view states the verdict on the excess as before, and leaves out the sentence on alpha, because beta is 0.8, alpha is zero and the residual risk is zero.
