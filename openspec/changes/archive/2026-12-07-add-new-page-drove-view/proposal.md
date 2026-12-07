# Proposal: "What drove it?"

## Why

"How am I doing?" says how far ahead of or behind the benchmark the portfolio is. The next question is why: which
holdings made the gap, and when it opened. Today's page spreads this over a performance table and the review signals;
the new page answers it in one view, "What drove it?", following the approved design.

## What Changes

- The view "What drove it?" on the new page (`#drove`), for the same period and benchmark as "How am I doing?":
  - A headline that names the holding that did the most for you or cost you the most, and one line on how many of
    your holdings beat the same money in the benchmark and how many fell short.
  - The balance: what the holdings that helped added, what the others cost, and the gap this leaves, in euros.
  - "When the gap opened": the euros gained or lost against the benchmark in each stretch of the period, quarters
    for a year or less, calendar years for longer periods, as a bar chart with axes and values.
  - "Every holding": each holding with its share of your money, what it made, what the same money in the benchmark
    made, and the euros it added to or took from the gap, sortable by effect or by size, with zebra rows.
- "What made the gap" on "How am I doing?" links to this view ("See all holdings").
- The period choice is shared by both views and kept in the address.
- The page data gains the stretches: for each period, the gap of each quarter or calendar year in it, from the same
  comparison Lens already makes for whole periods (schema 1.2.0, additive).

## Capabilities

### Modified Capabilities
- `new-page`: the view "What drove it?" and the shared period.
- `page-data`: the gap per stretch.
- `lens-job`: the job asks Portfolio Performance for the performance of each stretch.

## Impact

- Java: one more performance request to Portfolio Performance per stretch and run (local, GET only), at most about
  four quarters plus one per calendar year since the first trade; the same money comparison per stretch; golden files.
- Web: the view, its chart and table, unit and browser tests. No new dependencies.
- Today's page does not change. README and docs name the view in the preview.
- Not in this change: "Is my approach worth it?", "Try it", switching the default page.
