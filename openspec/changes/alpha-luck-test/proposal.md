# Proposal

## Why

The Strategy view says whether the excess over the benchmark is consistent with luck. That excess includes the part
that comes from a market exposure other than the benchmark's, for example from cash. A steady cash drag in a rising
market can be called distinguishable from luck although it says nothing about skill. Alpha, the part at the same
exposure, is shown but gets no verdict.

## What Changes

- The block "Luck and market exposure" keeps the verdict on the excess and adds one on alpha: whether alpha is
  consistent with luck or distinguishable from it at the 95% level, and how many years telling it from zero takes.
- The test uses alpha's own noise: the residual risk, the spread of the monthly returns that the benchmark does not
  explain at the measured beta, annualized.
- README: the alpha verdict in "Comparison with the benchmark".

This is a `fix`: it corrects what the page concludes from the figures, so a merge publishes a PATCH release.

Out of scope:
- a different significance level, a t-distribution or a correction for autocorrelated returns;
- a risk-free rate other than zero;
- a signal or a `status.json` field for the verdicts;
- the parked deposit mirror and the merging of share classes in the look-through.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `strategy-check`: the evidence against luck adds a verdict on alpha.

## Impact

- Code: `core/MonthlyReturns` (residual risk and the years needed for alpha), `page/StrategySection` and
  `page/Texts` (one sentence).
- No new request, setting or field of `status.json`.
