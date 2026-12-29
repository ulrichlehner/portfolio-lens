# Proposal: A one-glance "Today" view

## Why

A person opens Lens and wants to know, before anything else: what is my portfolio worth, what changed since yesterday,
how am I doing overall, and what do I hold at what price? The page answers harder questions first, all of them against
a benchmark. For the simple figures the person has to go back to Portfolio Performance and its dense dashboard.

## What Changes

- **A new first tab, "Today"**, that the page opens with. Links to the other views keep working.
- **The headline**: what the funds and shares are worth, the change of the last price day, and the gain overall, each in
  the reporting currency and percent. It names the day when that is not today, such as "Friday" on a Sunday.
- **A value chart** with the money put in, for 1 week, 1 month, this year, 1 year and all, with the gain of that period.
- **Three figures**: money put in, gain this year, and the return a year (the internal rate of return, IRR) with one
  sentence that explains it.
- **Where the gain comes from**: holdings still held, holdings sold, dividends, fees and taxes. They add up to the gain.
- **What you hold**: per holding the shares, current price, value, share of the portfolio, change of the last price day
  and gain since bought. It sorts by value, change or gain.
- **Page data**: these figures and the value series, as an additive schema version.

The view needs no benchmark and no provider key, and old benchmark prices do not hold it back.

## Limits

- It covers funds and shares, without cash, over all securities accounts of the file. PP's REST API cannot limit
  performance to one account.
- PP gives the IRR only for the whole file with its cash, or per instrument. Lens computes it for the funds and shares
  together from their cash flows. It is compared with PP's figure for the same scope before release (task 1.3).
- The page is as fresh as the last run and the prices in PP. It is not a live ticker.

## Not in this change

- Risk figures, monthly heatmaps, trading activity and tax or fee ratios.
- Comparison with the benchmark: "How am I doing?" keeps it.
- The classic page, live prices, alerts, and a choice of accounts.

## Capabilities

### Modified Capabilities
- `new-page`: the "Today" view, its place in the tabs and as the opening view.
- `page-data`: the figures of the view and the value series.
- `portfolio-performance`: periods that end on the valuation date, the last price day and the yearly return.

## Impact

- A minor release (`feat: ...`). No new setting, no new dependency, no new provider request.
- More local GET requests to PP per recalculation: up to 6 for the periods, 1 for the trades with costs, and about 80
  holdings requests plus one per month since the first trade for the chart. Task 1.2 measures the time.
- Code: a new `job/src/core/today.ts`, `pp_client.ts`, `lens_run.ts`, `page_data_writer.ts`, the schema and golden files,
  a new `web/src/views/Today.svelte` with its components, `route.ts`, `words.ts`, `Masthead.svelte`.
- Docs: `README.md`, `docs/how-it-works.md`, `docs/calculations.md`.
