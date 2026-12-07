# Design: "What drove it?"

## Context

The page data already holds, for each period, the money comparison of the whole portfolio (`periods[].beforeTax`) and
of each holding (`performance.benchmarks[].instruments[]`: capital, `moneyExcess`, `excessReturn`,
`benchmarkReturn`), and each holding's return and value (`performance.results[].instruments[]`). What it lacks is
the gap over time inside a period.

## Decisions

### D1. Holdings from the existing page data
"Every holding", the balance and the headline join `results[].instruments[]` and `benchmarks[].instruments[]` of the
chosen period by `uuid`. A holding's effect is its `moneyExcess`; one without a comparison (no capital in the period)
is listed without an effect, never as zero. The share of money is its closing value over the sum of closing values.
No page data change is needed for this part.

### D2. Stretches: one comparison per quarter or calendar year
For each period the job splits the window into stretches: quarters for periods of a year or less, calendar years
otherwise (the first and last stretch cut to the window). For each stretch it asks Portfolio Performance for the
performance between the stretch's dates and runs the same money comparison it runs for whole periods, starting from
what was held at the stretch's start. The page data gets `periods[].compare.stretches`:
`[{ kind: "QUARTER" | "YEAR", opening, closing, difference, partial }]`, or `null` without a benchmark.
- Each stretch answers "what did the same money in the benchmark do in this stretch", which a person can read alone.
  Because a gap carries over and grows, the stretches do not add up exactly to the whole period's gap. The chart says
  so in one line when the sum differs by more than 5 %; it never forces them to add up.
- Requests are GET only and local. Periods share the stretches they have in common, and a stretch that is a whole
  period (such as the current year) reuses that period's answer, so each window is read once per run. Like every
  performance read, they happen only when the run recalculates. A stretch PP cannot answer is left out and the other
  stretches of its period are marked `partial`; a stretch whose comparison misses money is marked `partial` too.

### D3. Schema 1.2.0
Additive only, described in `schema-1.json`.

### D4. Shared period
Both views read and write the period in the address (`#drove?period=THREE_YEARS`); switching views keeps it.

### D5. Chart
Bars from one zero line, square at the zero line and rounded at the end, the good and bad colours, a euro y-axis with
round ticks, stretch labels on the x-axis, values on the bars when they fit, and a keyboard readout like the growth
chart. The chart keeps its height for every period, so a period change moves nothing.

## Risks

- More PP requests: bounded by the number of stretches, all local; covered by a test with the fake PP server that
  counts them.
- A period with many years (since 2010) gives up to 17 bars: the chart switches to every second label below 480px.
