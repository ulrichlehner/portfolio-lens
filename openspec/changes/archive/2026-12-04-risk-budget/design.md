# Design

## Context

See proposal.md for the motivation. What exists today:

- The Strategy view covers the period since the first trade, from the comparison start when the benchmark prices
  start later. It already shows the tracking error from at least 36 monthly returns (`MonthlyReturns.Risk`).
- Lens reads the portfolio's return per monthly interval with its taxes added back (`MonthlyReturns`) and links them
  into the growth points of the lead card chart. PP's `/performance` reports no drop of the portfolio as a whole;
  `/performance/instruments` reports one per instrument only.
- `BenchmarkPrices.maxDrawdown` measures the benchmark on daily prices.
- The look-through reports each company's share of the positive securities value. Share classes and depositary
  receipts of one company count as separate companies.
- `LensRun.funds` lists the held instruments with an ISIN, largest first, for the composition reads of the
  look-through session, which also looks up each constituent. The benchmark's profile is already read for its running
  costs (`FundCostCache`, asked again every 30 days); its composition is not.
- `LENS_TAX_RATE` is parsed in `LensConfig` as a percentage with a decimal point.

## Goals / Non-Goals

**Goals:**
- Three measures on comparable bases for the portfolio and the benchmark.
- Limits that the user sets and Lens only reports against.

**Non-Goals:**
- Daily drawdowns of the portfolio: PP offers no daily portfolio series through the REST API.
- Changing the look-through's company identity.

## Decisions

### D1. Drawdown on the monthly interval returns, for both sides

The portfolio's largest drop is the largest fall from a previous high of its growth before taxes, linked from the
interval returns, over the growth points of the period since the first trade (from the comparison start). The
benchmark's is measured on the same points, not on its daily prices.

Alternative: the benchmark on daily prices, as `BenchmarkPrices.maxDrawdown` does. Rejected, because a daily series
finds deeper troughs than a monthly one, so the benchmark would look riskier than the portfolio for no real reason.
The README says that both are measured on month ends, so a drop within a month can be deeper.

Before taxes, like the other figures of the comparison: taxes paid at a sale would otherwise show as a drop.

### D2. Tracking error from the existing risk comparison

The row takes `MonthlyReturns.Risk.trackingError`, so it matches the evidence table of the same view. The benchmark
cell shows 0.00% with the note that it is the reference. Below 36 months the row says that at least 36 months are
needed, as the evidence table does.

### D3. Largest company from the look-through, the benchmark's from its composition

The portfolio's value is the company with the largest share in the look-through result, with its name and labelled
approximate, because the look-through has gaps (funds without a composition, share classes counted apart). The
benchmark's value is the largest weight among the rows of the benchmark fund's composition, after the existing
validation, and named.

Alternative: run the benchmark's composition through the look-through engine. Rejected as more work for the same
figure: a single fund's largest weight is its largest row.

### D4. The benchmark's composition is read on its own, like the fund costs

The read path of the held funds also looks up the constituents of each composition, up to 5,000 provider requests per
refresh. A world ETF has about 4,000 constituents, so reading the benchmark that way would spend thousands of requests
for one name and one weight. Instead Lens reads the benchmark's composition directly from the provider, as it reads the
fund costs: one request with a permit of `LENS_REQUEST_BUDGET`, validated with the existing validator, with no
constituent lookup. Only the result is cached, the largest constituent's name and weight with the date it was asked,
or that the provider had no usable composition, in a versioned file of the cache directory. An entry is asked again at
most every 30 days; a failed request is asked again with the next run. Without the local storage confirmation the file
is deleted and nothing is requested. The result never enters the look-through, exposures, overlaps or signals.

Alternative: read the benchmark with the held funds through the look-through session. Rejected because of the
constituent lookups above.

### D5. Settings and comparison

`LensConfig` parses the three limits like `LENS_TAX_RATE`, with the range above 0 and at most 100, into fractions in
`Settings`. A value is above its limit when it is strictly greater after rounding to two decimals of a percent, as the
page shows it. The page compares only; no signal, no `status.json` field, no change to the exit status.

### D6. Card placement

The card follows the evidence table in the Strategy view, since both use the monthly returns. Its table uses the
existing `Table` block of the view, with the columns: measure, your portfolio, benchmark, your limit. The marked
state uses the existing `bad` tone and a mark, and the limit column the `--muted` colour for "not set".

## Risks / Trade-offs

- [Month ends hide drops within a month] → Both sides use the same dates; the hint and the README say so.
- [The largest company share is understated when one company is held through several share classes] → Labelled
  approximate; merging is a parked change of its own.
- [The benchmark's composition costs requests] → One request at most every 30 days, without constituent lookups,
  counted against `LENS_REQUEST_BUDGET`.
- [A second, small read path for compositions] → It reuses the provider, the validator and the budget, and caches only
  the derived name and weight.
- [A user may read a limit as advice] → The card states measurements and conditions only, under the view's notice, and
  Lens sets no default.

## Migration Plan

No data change. Without the new settings the card shows the values and "not set". Rollback is a revert.
