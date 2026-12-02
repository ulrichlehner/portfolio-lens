# Proposal

## Why

The lead card answers "ahead or behind the benchmark", but it does not say why, it does not show the figure Portfolio
Performance shows for the same period, and its context is one long line in which the benchmark is easy to miss. A
user who is behind wants to see at once which positions cost the most against the benchmark, and to match Lens's
figures with the TTWROR in PP.

Colour carries little meaning today. A gain and "ahead" are blue, which reads as neutral or as a link, not as good.
Only the verdict text is coloured, so nothing on the page draws the eye to the result.

On a deployed install the lead card showed the benchmark by its ISIN only. The cache keeps an empty name when one
profile response had none, and asks again only at the next full refetch, up to 30 days later.

## What Changes

- The lead card gets a fixed order of lines:
  - the verdict;
  - both returns on the same money and the tax basis;
  - the comparison before taxes;
  - the portfolio's TTWROR and IRR as Portfolio Performance shows them, after taxes and fees;
  - the largest drags and lifts against the benchmark (up to three each, money excess before taxes, by name), or
    the largest contributors without a benchmark;
  - a labelled benchmark line with the fund's name and ISIN.
- State colours: ahead and gains are green, behind and losses are red, each with a light and a dark value. The lead
  card takes a tinted background and a coloured left edge in its state, so the result is the first thing seen.
- The chart colours for positive and negative values become the same green and red, so a gain looks the same in a
  chart and in the lead card. The share colour moves from green to blue, so no colour stands for two things.
- The design guide names the state colours, when a background may carry a state, and that sign and direction
  always come with the colour.
- A cached empty benchmark name is asked again at most once a day, until a name arrives.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `page-views`: "Overview lead card" gets the PP figures, the drags and lifts and the benchmark line.
- `page-design`: a new requirement "State colours".
- `page-graphics`: "Chart colours" names green for positive and red for negative values.
- `benchmark-comparison`: "Benchmark name" asks again for a missing name, once a day at most.

## Out of scope

- No new PP requests and no new calculation: the TTWROR and the money excess are on the page already.
- Recommendations: the drags and lifts are measurements. Nothing says to sell or buy.
- Colouring the other views beyond the chart colour change. The Signals, Strategy and Funds views keep their
  layout.
- The interface of `status.json`, the `LENS_*` settings and the exit statuses do not change.

## Impact

- `page/OverviewSection.java` (lead card), `page/PerformanceSection.java` (drivers, PP figures), `page/Texts.java`, `page/Style.java` (tokens and lead card styles),
  `page/Charts.java` comment, `job/BenchmarkRefresher.java`.
- The cache format does not change.
- Commit type `feat`: the page changes what it shows. It releases a MINOR version.
