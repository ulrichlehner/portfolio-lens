# Design

## Context

`MonthlyReturns.risk` computes from at least 36 monthly returns before taxes the annualized mean excess, the tracking
error, the information ratio, beta, alpha and the years needed to tell the mean excess from zero at the 95% level,
`(1.96 / information ratio)^2`. `Risk.distinguishable()` compares these years with the years measured. The page
states this verdict, then splits the excess into the exposure part `(beta - 1) * benchmark mean` and alpha.

## Goals / Non-Goals

**Goals:**
- A verdict on alpha, on the same terms as the verdict on the excess.

**Non-Goals:**
- Replacing the verdict on the excess: it answers whether the difference the user got is more than luck.
- A more exact test: the existing verdict uses the same normal approximation.

## Decisions

### D1. Residual risk and the appraisal ratio

The residuals are the monthly returns minus `alpha_m + beta * benchmark`, with the monthly alpha `alpha_m`. The
residual risk is their standard deviation with `n - 2` degrees of freedom, annualized with `sqrt(12)`. The appraisal
ratio is the annualized alpha divided by the residual risk, and the years needed are `(1.96 / appraisal ratio)^2`,
the same form as for the excess. Alpha is distinguishable from luck when the years needed are at most the years
measured.

This leaves out the uncertainty of beta in alpha's standard error, a factor of `sqrt(1 + mean^2 / variance)` of the
benchmark's monthly returns, about 1 to 2% for an equity index. Alternative: the exact regression standard error.
Rejected, because the verdict would then follow a different rule than the one on the excess for a difference that
does not change the outcome in practice.

### D2. Undefined cases

Residual risk zero, as when the portfolio moves exactly with a multiple of the benchmark, gives no appraisal ratio,
and the sentence on alpha is left out, as the information ratio shows "–" when the tracking error is zero. Alpha
zero gives infinitely many years, shown as "more than 999", as for the excess.

### D3. Text

After the sentence on beta and alpha, one sentence: "At the same market exposure, alpha is consistent with luck:
telling it from zero at the 95% level takes about {n} years." or "... alpha is distinguishable from luck at the 95%
level." The words stay measurements and pass `testStrategyHasNoRecommendationWords`.

## Risks / Trade-offs

- [Two verdicts can disagree] → That is the point: the excess can be real while alpha is not. Both sentences name
  what they test.
- [Monthly returns are not independent] → The same assumption as the existing verdict; out of scope.

## Migration Plan

No data change. Rollback is a revert.
