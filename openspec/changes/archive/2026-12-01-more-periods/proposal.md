# Proposal

## Why

The page offers four periods: year to date, 1 year, 3 years and since the first trade. Readers compare a
portfolio over 2, 5 and 10 years as well, and the Overview, which leads with the portfolio against the benchmark,
has no period selector of its own. It follows whatever was last picked in the Performance view. The benchmark is
named only by its ISIN.

Every period is rendered into the page in full. A large portfolio already uses 27,572 of 30,000 elements, and
three more periods would add about 10,500. More periods therefore need a different way to carry them.

## What Changes

- **Seven periods:** year to date, 1 year, 2 years, 3 years, 5 years, 10 years and since the first trade.
  - A period that would start before the first trade stays disabled with its reason, as today.
  - 1 year stays the default.
  - PP is asked for each available period: two GET requests per period, as today, so up to six more requests per
    recalculation.
- **Period selector on the Overview:** the period tabs are also in the Overview's toolbar. The selection is one
  for both views and is kept in the page address.
- **Periods everywhere a period applies:**
  - Overview lead card, lift and drag, contributors, and returns per period (one row per period)
  - Performance key figures, instrument table, value bridge, kinds and rankings
  - The open lots do not depend on a period and stay as they are.
- **Periods built on demand:**
  - The server renders the default period as today.
  - The other periods are embedded as compact data, and the script builds their figures, tables and charts when
    one is selected. The Exposure view already builds its rows this way.
  - Without scripts the page shows the default period, as today.
  - The page stays below 30,000 elements and 3 MB with every period available.
- **No layout shift between periods:** every period shows the same key figure tiles. When the benchmark prices do
  not cover a period, its benchmark tiles read "not available" with the reason, instead of disappearing and leaving
  a notice below the row, which today changes the width of every tile.
- **Benchmark name:** the page names the benchmark with the name the provider gives it, followed by its ISIN.
  Whether the provider's profile response holds a name for an ETF has not been checked against the live API (task
  1.1). Without one the page keeps showing the ISIN.
  - The name comes from the provider profile that Lens already requests for the price currency, so there is no
    new request.
  - It is kept in the benchmark cache. A cache written by the previous release has no name and still works. The
    next update requests the profile once to get the name, and until then the page shows the ISIN.
  - Without a name the page shows the ISIN, as today.
- **`status.json`:** `performance.periods` can list the new period identifiers `2y`, `5y` and `10y`. This only
  adds values and is compatible.

This is a `feat` and releases a MINOR version. The status file gains values, not fields, and the cache stays
readable in both directions, so nothing is breaking.

### Out of scope

- Custom date ranges. They would need PP data at page time, which the static page cannot fetch.
- The Review signal rules and their windows. They keep 1 year, 3 years and since the first trade, so the signals
  and their counts in `status.json` do not change.
- New calculations per period beyond what each period already shows.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `portfolio-performance`: "Fixed periods" (seven periods).
- `performance-view`:
  - "Period selector" (seven periods, also on the Overview, one selection)
  - "Performance section without scripts" (the default period only)
  - new requirement "Same key figures in every period"
- `page-views`: "Stable layout across views" (a period built on demand may change the height below the toolbar,
  never above it).
- `page-graphics`: "Charts without scripts" (the default period's charts on the server, the others built by the
  script from embedded data).
- `benchmark-comparison`: "Benchmark price cache" (the name is kept with the prices), and a new requirement
  "Benchmark name".
- `lens-job`: "Performance and benchmark status" (the new period identifiers).

## Impact

- **Code:**
  - `core/PerformancePeriods`
  - `job/LensRun` (requests per period), `job/StatusFile` (period ids), `job/BenchmarkCache` and
    `job/BenchmarkRefresher` (name)
  - `provider/EulerpoolBenchmarkSource` (read the name from the profile)
  - `page/PerformanceSection`, `page/OverviewSection`, `page/PerformanceScript` (build a period from data),
    `page/Texts` and tests
  - `core/ReviewSignals` keeps its fixed period list.
- **Requests:**
  - up to six more PP GET requests per recalculation
  - one provider profile request, once, for a cache written by the previous release
- **Page size:** grows by the embedded data of each extra period (a few kilobytes per 100 instruments) instead of
  by rendered tables.
- **Docs:** README description of the periods and the benchmark.
