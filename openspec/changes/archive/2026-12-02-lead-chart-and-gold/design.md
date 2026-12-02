# Design

## Context

The lead card (`OverviewSection.moneyLead`, also used for the Strategy view since the first trade) has a verdict, a
table at most 760 px wide, the largest drags and lifts, and the sources. On a wide screen the right side of the card
is empty. Lens already has what a chart needs: `MonthlyReturns` holds month intervals before taxes, with boundaries on
the valuation date's day of each month, every 31 December and every period opening, and `BenchmarkPrices` gives a
price on any day. The benchmark is one ISIN with one cache file, `benchmark.json`, which `BenchmarkCache.load`
deletes when the ISIN differs. No line chart exists yet; `Charts` draws bars.

## Goals / Non-Goals

Goals: fill the lead card with a chart that shows how the gap came about; add gold as a second yardstick; make the
meaning of signed numbers visible at a glance; make long tables easy to follow.

Non-goals: see "Out of scope" in the proposal.

## Decisions

### D1 Growth of 100, time-weighted, before taxes

The chart shows growth of 100 from the period opening: for the portfolio the linked before-tax returns of the month
intervals (`MonthlyReturns.Interval.beforeTax()`), for the benchmark and gold their price returns between the same
boundaries. This is the standard performance chart and needs no new data.

Alternative considered: the value of the same money over time (the money comparison the table shows). It needs the
value of the compared instruments at every boundary, which Lens does not read from PP today, and the lines would be
dominated by deposits. Rejected for now.

Consequence: the chart is time-weighted and the table is money-weighted, so their end figures can differ, in rare
cases even in direction. The chart title says "Growth of 100, time-weighted, before taxes", and the info hint explains
the difference in one sentence. If the user finds this confusing in practice, the money chart is a follow-up.

### D2 Gold instrument and the provider check

Gold uses the benchmark machinery with another ISIN: `EulerpoolBenchmarkSource` for the profile and prices,
`BenchmarkRefresher` for the refresh, a `BenchmarkCache` on its own file (`gold.json` in a `gold` directory next to
`benchmark`). `BenchmarkCache` gets the file name as a parameter; the benchmark keeps `benchmark.json`, so the cache
of the previous release stays valid.

Default `DE000A0S9GB0` (Xetra-Gold): physically backed, in EUR, no conversion for a EUR portfolio. Whether Eulerpool
has prices for it is not verified. Task 1.1 checks it before any code: back up `benchmark/benchmark.json` in the
cache volume, make one run with `LENS_BENCHMARK=DE000A0S9GB0`, read the `benchmark` state in `status.json`, then
restore the backup. This costs up to three provider requests and touches no composition data. If Eulerpool has no prices, the fallback is
`IE00B579F325` (Invesco Physical Gold, USD, converted with the provider's FX rates); if neither works, implementation
pauses and the user decides.

### D3 Comparison against gold

`BenchmarkComparison` already takes a `BenchmarkPrices`. The lead card computes the before- and after-tax comparison a
second time with the gold prices, with the same tax rate and the same "taxes in a shorter period" rule. Gold is shown
as one line below the table, not as columns, so the table keeps its width and the card keeps one verdict: "Ahead of
gold by EUR 2,000.00 and 2.86 pp after taxes", with its meaning marker. The card's state colour follows the benchmark
only.

### D4 Chart layout and drawing

- Wide (card at least 1100 px): a grid of two columns, the table, lists and sources left (at most 760 px), the chart
  right, top-aligned with the table. Narrow: the chart below the table, full width, 200 px high.
- Inline SVG from `Charts`, drawn on the server, no script: polyline per series, a horizontal line at 100, the opening
  and closing dates under the axis, the end value of each line at its right end (labels moved apart when closer than
  one line height). Portfolio solid 2.5 px, benchmark dashed 1.5 px, gold dotted 1.5 px. A legend above the chart
  names the three with their strokes.
- Text equivalent: a `<details>` "Values" with a table of the boundaries and the three values, like the other charts.
- Every period is rendered into the page already; the chart adds one small SVG per period (about 1 KB for 13 points).

### D5 Line colours

New data tokens, added to the guide and `:root` first: `--c-port` (portfolio, the content ink: `#1d2125` light,
`#e6e8ea` dark), `--c-gold` (`#9a6f00` light, `#e0b341` dark). `--c-bench` stays. Each is checked at 3:1 against the
panel and both state tints in both themes by `StyleTest`; values are adjusted if a pair fails.

### D6 Meaning markers

A helper in `PerformanceSection` (next to `figure`) renders a signed figure with a meaning: `<span class="good">`
or `bad`, with `<span class="dir" aria-hidden="true">▲</span>` before the sign (`mark` is taken by the cell
markers). Columns carry the flag `Col.meaning`, so the server and the page script mark the same cells. Zero renders plain. Places, found by
going through the views:

- Overview: lead card differences and gold line, drivers, lifts and drags table, returns per period (portfolio
  return), largest contributors.
- Performance: return, excess, contribution, open lot gains and excess.
- Strategy: excess per calendar year, the before-costs-to-after-taxes chain (excess lines), keep-or-replace
  break-even, sale gains.
- Signals: not marked. A signal row is a warning already, its measured values are prose ("1 year: −3.20 pp"), and
  a mark in every clause would add weight without meaning.
- Not marked: values, shares, counts, costs, fees, taxes, rates, TER, units.

Bars keep their colours; the mark goes on the text figure. The guide's rule "Signs, direction and marks besides
colour" stays: the sign remains in the text.

### D7 Row stripes

Token `--row-alt` (light `#f6f7f8`, dark `#212529`, both distinct from `--hover`). CSS
`table.perf tbody tr:nth-child(even of :not(.detail,.group,.total))`, with the detail row of a striped row striped
too, only for tables with more than five data rows: the table matches
`:has(>tbody>tr:nth-child(6 of :not(.detail,.group,.total)))`, so short tables stay calm. Pure CSS, so the rows the
page script renders for other periods are striped the same way without a class from Java. `:nth-child(… of …)` is supported by current
Chrome, Safari and Firefox; an older browser shows no stripes, nothing else changes.

## Risks / Trade-offs

- Time-weighted chart against money-weighted table (D1): explained on the chart; follow-up possible.
- Gold prices may not exist at the provider (D2): checked first, fallback named.
- Markers in every table add visual weight: they use the existing state colours at body weight, and neutral numbers
  stay unmarked. Checked in the browser on every view, light and dark.
- More provider requests: one to three per day for gold.

## Migration Plan

New cache file only; the benchmark cache is unchanged. No migration.

## Open Questions

- Whether the chart should switch to the money comparison later (D1).
