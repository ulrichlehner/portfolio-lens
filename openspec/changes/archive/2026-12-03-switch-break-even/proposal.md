# Proposal

## Why

The Strategy view's "Replace a fund" table reverses the effect of the tax a switch costs today. A sale tax paid now
puts switching behind, so keeping a fund can trail the benchmark by some amount per year and still tie. The current
formula, `tax / (value * years) - TER difference`, instead requires the fund to beat the benchmark. With a fund worth
20,000, 1,000 of tax on a switch, a flat benchmark, equal fund costs and no tax at the horizon, keeping ties at about
-1.02% a year over 5 years, while the page shows +1.0%. The spec scenario and its test assert the reversed value, so
the tests pass. The figure bears directly on a taxable sale, so it should be fixed before the planned benchmark
scorecard and independently of it.

## What Changes

- The break-even per horizon becomes the yearly excess at which keeping and switching end with the same value after
  taxes, when both sides sell at the end of the horizon. Keeping then only postpones the tax a switch costs today, so
  the break-even is zero in a flat market and slightly negative in a rising one: keeping does better unless the fund
  trails the benchmark by more than that.
- The benchmark return assumed over the horizon is the middle return the Strategy view already shows for the running
  costs (the median of the benchmark's rolling returns), and 0% when that range is not available. The page names it.
- The excess is measured after the fund's own costs, as the page hint already says. The TER difference to the
  benchmark is then already part of the excess and no longer enters the break-even. It stays in the table as its own
  column.
- The tax a switch costs today uses the same basis as the liquidation tax of the benchmark comparison: taxes already
  paid on deemed income of the fund reduce it, never below zero.
- The spec scenario "Break-even" and `StrategyCheckTest.testBreakEvenOfKeepingAFund` are corrected, and scenarios
  are added for a flat benchmark, a short benchmark history, prepaid tax, and a fund without unrealized gains.
- README: the Strategy view's description of replacing a fund names the break-even's sign and its assumptions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `strategy-check`: the requirement "Keep or switch a fund" changes its break-even definition, its scenario, and
  the stated assumptions (sale at the end of the horizon, benchmark return, prepaid tax on deemed income).

## Impact

- Code: `StrategyCheck.switches` in `src/main/java/io/portfoliolens/core/StrategyCheck.java`, the replace table
  and hint in `StrategySection` and `Texts` (`StrategyReplaceHint`, break-even columns).
- Tests: `StrategyCheckTest`, and page tests that render the replace table.
- Release: a user-visible fix of a shipped figure, so a `fix` commit and a PATCH release. No setting, command, exit
  status, `status.json` field or cache format changes.
- No new requests to PP or a provider.

## Out of scope

- The benchmark scorecard: mirroring external deposits and withdrawals, cash timing, and portfolio-level risk.
- The coverage denominator that leaves out instruments with trade warnings; a separate fix.
- Offsetting the switch tax with losses of other positions; the Sell table keeps listing them as facts.
- Tax rules beyond one flat rate on investment income, such as partial exemptions or holding-period exemptions.
- The "distinguishable from luck" test and the look-through weight checks.
