# Proposal: "Is my approach worth it?"

## Why

"How am I doing?" and "What drove it?" answer how far the portfolio is from the benchmark and why. The question
behind both is whether picking and mixing holdings is worth the effort at all, compared with simply holding the
benchmark fund. Today's page answers it in the Strategy view, in dense tables written for people who know the
terms. The new page answers it in one view, "Is my approach worth it?", following the approved design.

## What Changes

- The view "Is my approach worth it?" on the new page (`#approach`), always since the first trade, against the
  configured benchmark:
  - A headline in money: "Your mix beat <benchmark> alone by €N" or "<benchmark> alone would have left you €N
    richer", and one line on how many of the last calendar years you were ahead.
  - Three facts under it: the difference per year in percentage points, how sure that difference is (the gap level
    already in the page data), and the price of the approach in plain words (how many holdings against one fund).
  - "Year by year": what the money made in each complete calendar year, your mix next to the benchmark alone, as a
    grouped bar chart with a percent axis, values and a keyboard readout.
  - Three side-by-side comparisons, your mix against the benchmark alone: the deepest drop (largest fall from a high
    before it recovered, from the monthly growth line), the fund fees a year in euros, and the holdings to look
    after.
  - "Your bets": the core and each bet with what it earned more or less than the same money in the benchmark, its
    share of your money and whether its result can be told from luck yet, in plain words.
  - With too short a history (under a full calendar year) the view says so and shows only the facts it has.
- The page data gains the fund fees a year of the portfolio and of the same money in the benchmark, from the fund
  costs (TER) Lens already reads for the Strategy view (schema 1.3.0, additive). No new requests.

## Capabilities

### Modified Capabilities
- `new-page`: the view "Is my approach worth it?".
- `page-data`: the fund fees a year.

## Impact

- Java: one aggregate added to the strategy facts in the page data; golden files. No new requests to Portfolio
  Performance or providers.
- Web: the view, its chart and cards, unit and browser tests. No new dependencies.
- Today's page does not change. README and docs name the view in the preview.
- Not in this change: "Try it" (selling, switching and buying scenarios, which take over "Keep or switch" and "Sell a
  position" of the Strategy view), the risk budget, switching the default page.
