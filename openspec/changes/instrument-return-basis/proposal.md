# Proposal

## Why

PP calculates an instrument's time-weighted return without its taxes: its single-security calculation ignores tax
bookings, removes the taxes from buys and sells and counts dividends before their taxes. The instrument return is
therefore already before taxes and after fees. `benchmark-best-practice` (design D4) added the instrument's taxes back
a second time, so an instrument that paid taxes looked better against the benchmark than it was, and
`behind-benchmark` fired less often. A real run showed the effect: an instrument that tracks nearly the same index as
the benchmark came out far ahead of it with a per-interval add-back, which cannot be.

`behind-portfolio` compares the instrument's return, before taxes, with the portfolio's return, after taxes, so the
bases differ there too.

## What Changes

- The instrument's excess return is PP's instrument return less the benchmark return, with nothing added back.
- `behind-portfolio` compares the instrument's return with the portfolio's return before taxes: linked from the
  monthly intervals when there are benchmark prices, else the period's own add-back.
- The money excess stays as it is. Lens computes the contribution after taxes, so adding the taxes back there is right.
- Texts name the basis: the instrument return is before taxes and after fees as PP calculates it.
- No new PP requests. This is a `fix`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `benchmark-comparison`: "Instrument against the benchmark" compares PP's instrument return as reported.
- `review-signals`: "Behind the portfolio" compares before taxes on both sides.

## Out of scope

- Monthly instrument requests. They are not needed, because PP's instrument return has no taxes in it.
- The portfolio's add-back, the after-tax comparison and the signal thresholds stay as they are.

## Impact

- `core/BenchmarkComparison.instrument`, `core/ReviewSignals.behindPortfolio`, `page/Texts`, README, tests.
- Interface: none. `status.json`, the cache, commands, settings and the requests stay as they are. `fix`, PATCH.
