# Design

## Context

See proposal.md for why. The break-even is calculated in `StrategyCheck.switches` from the fund's closing value, its
unrealized gains since the first trade, the tax rate and the TER difference, and rendered by
`StrategySection.replacements` with the hint `Texts.StrategyReplaceHint`. `StrategyCheck.range` already provides the
low, middle and high annualized rolling return of the benchmark for the cost drag, and
`BenchmarkComparison.BeforeTax.liquidationTax` already reduces the tax of a sale by tax prepaid on deemed income.

## Goals / Non-Goals

**Goals:**
- One break-even per horizon with a correct sign, under assumptions the page names.
- The same tax basis for a switch as for the liquidation in the benchmark comparison.

**Non-Goals:**
- Showing several variants (no sale at the end, several returns) side by side.
- Modelling tax rules beyond one flat rate.

## Decisions

### D1. Both sides sell at the end of the horizon

With `V` the fund's value, `T` the tax a switch costs today, `t` the rate, `G = (1 + r)^h` the benchmark's growth
over the horizon and `K = (1 + r + x)^h` the fund's growth:

- keep: `V * K`, less `t * (V * K - V)` on the growth, less `T` still owed on today's gain
- switch: `(V - T) * G`, less `t * ((V - T) * G - (V - T))`

Setting both equal gives `K = G - (T / V) * (G - 1)`, so the break-even is `x = K^(1 / h) - (1 + r)`. The rate drops
out. With `r = 0` the break-even is zero; with `r > 0` it is negative, because keeping earns on the postponed tax.

Alternative considered: no sale at the end (`x = (1 + r) * ((1 - T / V)^(1 / h) - 1)`, about -1.02% a year in the
example). Rejected by the user: the tax is postponed, not avoided, and this variant makes switching look costlier
than it is.

### D2. The excess is after the fund's costs

The page hint already defines the excess as after the fund's costs, so the TER difference is part of `x` and is not
subtracted again. The table keeps the TER difference as its own column, as a fact. Alternative considered: an excess
before fund costs with the TER difference added to the break-even. Rejected: it would change the meaning the page
already states and mix two figures in one.

### D3. The benchmark return is the middle return of the range

`r` is `Range.middle()` from `StrategyCheck.range`, the median of the benchmark's rolling annualized returns that the
cost drag already shows. Without a range, `r = 0` and the hint says so. `switches` takes the range as an input instead
of computing it again. Alternative considered: a fixed 0%. Rejected by the user: it always shows zero and hides the
gain from postponing the tax.

### D4. The tax today uses the liquidation basis

`T = max(0, t * max(U, 0) - prepaid)`, where `prepaid = max(0, taxes - t * max(base, 0))`, with `U` the fund's
unrealized gains, `taxes` the taxes it paid and `base` its realized gains and dividends since the first trade. This
is the per-instrument rule of `BeforeTax.liquidationTax`. Extract that rule into one static helper used by both, so
the two figures cannot drift apart.

### D5. Rendering

The break-even keeps its sign: a negative value shows with a minus, so "keeping does better unless the fund trails by
more than 0.27%" reads as `-0.27%` under the column "Break-even". The hint `StrategyReplaceHint` is rewritten to say:
the break-even is the excess per year after the fund's costs above which keeping ends ahead; both sides are taxed at
the rate when sold at the end of the horizon; the benchmark is assumed to return the named middle return, or 0%
without enough history. The assumed return is formatted like the cost drag's range.

## Risks / Trade-offs

- [A negative middle return makes the switch side end with a loss, which the flat-rate model refunds at the rate]
  → Accept: the same symmetric rate applies everywhere in the Strategy view. The break-even is then positive, which is
  correct under that model.
- [The middle return is a historical median, not a forecast] → The hint names its source, as the cost drag does.
- [Readers may expect a positive hurdle] → The hint states that a negative break-even means the fund may trail by that
  much.

## Migration Plan

No data or interface change. The next run after the release shows the corrected figure. Rollback is a revert.
