# Proposal

## Why

A portfolio that is behind the benchmark by a fraction of a percentage point a year gets the same red card, red
verdict and the word "Behind" as one that is far behind. A reader without a finance background takes that for an alarm,
while such a gap is within what chance alone produces for a portfolio that moves like the benchmark. The page already
measures the usual swing (the tracking error) but uses it only in the Strategy view.

## What Changes

- Every comparison of the whole portfolio with the benchmark gets one of three levels: **about level**, **behind or
  ahead within the usual swings**, and **clearly behind or ahead**.
- The level comes from the usual swing: the tracking error times the square root of the period's length in years.
  Up to one usual swing is about level, up to 1.96 is within the usual swings, more is clear.
- The Overview lead card words its verdict by the level and carries the red or green background only at the clear level.
  About level, the card and its difference figures are neutral.
- A small scale under the verdict shows the range of the usual swings and where the portfolio stands on it.
- The Performance view's excess tile and the Strategy view's verdict use the same level and words.
- With fewer than 36 months of history the page has no level: the card stays without a state background and says that
  the history is too short to judge the size of the gap.
- **BREAKING** for readers of the page only in wording: "Behind the benchmark by ..." becomes level-dependent text.
  No setting, file or status field changes.

Out of scope:

- Signals and their counts. A signal stays a measurement against a fixed rule.
- Colours of single instruments: their excess, contributions and the lists of what cost and helped the most.
- The rows of the bet scoreboard, which is a separate change and has its own verdict column.
- The comparison with gold. It keeps its sign colour and gets no level.
- New settings for the thresholds.

## Capabilities

### New Capabilities
- `excess-levels`: the three levels, the usual swing behind them, the words for each level and the scale.

### Modified Capabilities
- `page-design`: "State colours" (the lead card carries a state background only at the clear level) and "Meaning
  markers" (a difference of the whole portfolio to the benchmark is coloured by its level).
- `page-views`: "Overview lead card" (the verdict is worded by the level).

## Impact

- Code: a small core class for the level, `OverviewSection`, `PerformanceSection`, `StrategySection`, `Texts`, `Style`
  (one neutral lead card variant from existing tokens), `Guide` and `GuideTexts`.
- No new request to PP or a provider: the tracking error is already computed for the risk-adjusted comparison.
- Docs: `docs/calculations.md` and `docs/how-it-works.md`.
- Tests that assert the verdict text or the lead card's state classes.
