# Proposal

## Why

The money comparison with the benchmark ("same money and dates") compares each purchase lot on its own: the
benchmark copy of a lot starts at the lot's entry value and stops at its sale. When sale proceeds are reinvested,
the benchmark copy restarts at the new purchase amount instead of carrying on, so the figure is a sum of separate
bets rather than an answer to "did I end with more or less money than the benchmark would have given me". The README
also describes a different method (every deposit and withdrawal mirrored), and instruments with trade warnings drop
out of the compared share instead of lowering it.

The user decided to mirror their own buys and sales instead: every time they bought, the same amount goes into one
running benchmark account, and every time they sold, the same amount comes out. This answers "did what I bought beat
the benchmark, given when I invested", with money that compounds the way it did in the portfolio. Cash held between
trades stays outside the comparison by design.

## What Changes

- The portfolio's money comparison with the benchmark, before taxes and after fees, becomes a mirror of the compared
  instruments' cash flows into one benchmark account: positions held at the opening enter at their value then, each
  buy adds its amount, each sale and each dividend takes out its amount, all at the benchmark price of the day. The
  difference is the portfolio's earnings less the account's earnings.
- Both sides' returns are shown on the same average invested capital, so the difference in points matches the
  difference in money.
- Dividends are dated from one additional instrument read per existing monthly interval (income only). A single
  dividend in an interval uses its date; several use the interval's closing date.
- A purchase is mirrored at the benchmark price of the purchase day, so holding the benchmark fund itself compares
  even (today the benchmark copy opens the day before the purchase).
- Instruments that cannot be mirrored (trade warnings, short positions, missing values or benchmark prices) are left
  out of both sides and still count in the compared share, which the page states together with how many instruments
  were left out.
- The Overview lead card leads with the comparison before taxes. The comparison after taxes stays as the second row
  of its table, computed from the same mirror with the existing rules.
- Gold uses the same mirror with gold prices.
- The after-tax comparison and the Strategy view's extra taxes use the new earnings without changing their rules.
- README: "Comparison with the benchmark" describes the mirror of buys and sales, the dividend reads, what is left
  out, and that cash is not part of it; the Overview description says it leads with the figure before taxes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `benchmark-comparison`: "Portfolio against the benchmark before taxes" changes from lot windows to the mirror of
  buys, sales and dividends; new requirements for dated dividends and for the compared share and left-out instruments.
- `page-views`: "Overview content" and "Overview lead card" lead with the comparison before taxes.
- `gold-comparison`: "Portfolio against gold" uses the same mirror.

## Impact

- Code: `BenchmarkComparison` (portfolio money comparison and coverage), a new mirror calculation in `core`,
  `LensRun` (one income read per monthly interval, passing flows to the comparison), `OverviewSection` (lead order),
  `Texts`, and the tests of these.
- Requests to PP: one more GET `/performance/instruments` with `metrics=income` per monthly interval, made only with
  benchmark prices and only when the portfolio changed, like the existing interval reads.
- No new provider requests. No change to settings, commands, exit statuses, `status.json` or the cache format.
- Release: a user-visible change of the main figure, so a `feat` commit and a MINOR release.

## Out of scope

- Mirroring external deposits and withdrawals (the cost of cash held between trades); a later change.
- The risk budget (largest drop, distance from the benchmark, largest single company); change 2b.
- The per-instrument money excess, the drags and lifts, the open lots and the review signals keep the lot method, as
  holding-level analysis.
- The time-weighted comparison per period, the monthly returns, the risk-adjusted figures and the luck test.
- The look-through weights and share classes.
