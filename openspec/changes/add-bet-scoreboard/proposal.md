# Proposal

## Why

Lens says whether the whole portfolio is ahead of or behind the benchmark, and it ranks single instruments. It does
not answer the question an investor with a view asks: which of my deviations from the market paid off, how much of my
money is in them, and is the result skill or luck? A check of a real portfolio showed a broad core that tracks the
benchmark and a handful of deviations whose gains and losses cancel out. The page shows no such picture today.

## What Changes

- A new card "Your bets against the benchmark" in the Strategy view.
- Lens splits the instruments into the **core** (funds that hold much the same as the benchmark) and **bets**
  (everything else: region funds, theme funds, single shares).
- One row for the core, one row per bet and a total row. Each row shows the share of today's securities value, the date
  it was first held, the money excess before taxes against the benchmark, the excess per year, and a verdict: consistent
  with luck, distinguishable from luck, or history too short.
- The total row equals the money excess of the Overview lead card since the comparison start, so the card explains that
  figure instead of adding a second one.
- A lead sentence in plain words: the share of the bets and what the bets and the core each earned against the benchmark.
- Two optional settings: `LENS_CORE` names the core instruments by ISIN, `LENS_BETS` groups instruments into named bets.
- The guide gets a concept "Core and bets", a tour step, a "How to read" note and a what's new entry.

Out of scope:

- Recommendations, ratings, target weights or forecasts. The card states measurements only, like the rest of the view.
- Automatic names for bets from regions or sectors. A bet is named after its instrument unless `LENS_BETS` groups it.
- The comparison after taxes per bet. The Overview compares the whole portfolio after taxes.
- Periods other than the one since the comparison start.
- A fix for the lead card that titles the period with the first trade while it compares from the comparison start.

## Capabilities

### New Capabilities
- `bet-scoreboard`: the split of the instruments into core and bets, the figures per row, the verdict on luck, the two
  settings and the card in the Strategy view.

### Modified Capabilities

None. The card sits in the Strategy view next to the existing cards and changes none of their requirements. The guide
entries follow the existing `page-guide` requirements.

## Impact

- Code: a new core class for the split and the rows, `StrategySection` and `Texts` for the card, `LensConfig` for the two
  settings, `LensRun` to read monthly instrument returns and the benchmark's composition, `Guide` and `GuideTexts`.
- PP requests: one more instrument performance request per monthly interval, GET only, local.
- Provider requests: the composition of the benchmark fund, cached like the compositions of held funds, under the same
  provider conditions and request budget.
- Docs: `README.md` configuration table and the page in `docs/` that describes the Strategy view.
- No new dependency. No change to `status.json`.
