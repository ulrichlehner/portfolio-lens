# Proposal

## Why

Lens shows what a portfolio holds, but not how it has performed. Users want to see which positions do well,
which do not, what drives a result above or below a broad market index, and where their money would have done
better in that index. PP's REST API v1 already publishes portfolio and per-instrument performance and trades,
and Lens reads none of it.

## What Changes

- Lens reads `GET /v1/files/{file}/performance`, `/performance/instruments` and `/trades` (GET only, as today)
  for fixed periods: year to date, 1 year, 3 years and since the first trade.
- New Performance section on the page, before Exposure:
  - per period: portfolio time-weighted return (TTWROR) and money-weighted return (IRR), and the value bridge
    from opening to closing value (gains, income, fees, taxes, currency effect, net deposits);
  - an instrument table with return, money contribution to the result, currency part, dividends, costs,
    volatility and maximum drawdown, including positions sold during the period;
  - the largest positive and negative contributors;
  - grouping of contributions by instrument kind (fund, share, other);
  - a "Cash and other" row so that the contributions add up to the portfolio's result;
  - positions held for a short time marked as such and kept out of the contributor ranking.
- New benchmark comparison, configured with the new setting `LENS_BENCHMARK` (the ISIN of an ETF, an
  accumulating broad index ETF is recommended):
  - historical prices come from Eulerpool (`/api/1/etf/quotes/{ISIN}`), converted to the reporting currency
    when needed, cached in `LENS_CACHE_DIR` and fetched incrementally;
  - portfolio return compared with the benchmark return for each period;
  - per instrument: the benchmark return over the same holding window, the excess return and the money
    the position earned above or below the same money in the benchmark;
  - per open lot: the lot's result compared with the same amount invested in the benchmark on the same day.
- `check` reports whether a benchmark is configured and usable.
- `status.json` gains a `performance` and a `benchmark` object.
- The page gets four sections instead of three, and the top bar links to all four.

This is a `feat` and releases a MINOR version: a new `LENS_*` setting, new `status.json` fields and new cache
entries. Nothing existing changes incompatibly.

### Out of scope

- Review signals or any flags suggesting what to sell (planned as a later change, `review-signals`).
- Any buy, sell or hold recommendation. Lens states facts only.
- Performance attribution through the look-through (which companies inside funds drove the return).
- A shadow portfolio that replays every deposit into the benchmark; v1 has no dated cash flow list.
- Grouping by PP taxonomies; v1 does not publish them.
- Benchmarks from sources other than Eulerpool, and blended benchmarks.
- Any change to Portfolio Performance or its API.

## Capabilities

### New Capabilities

- `portfolio-performance`: reading portfolio and instrument performance and trades from PP for fixed periods,
  and deriving returns, money contributions, the reconciliation to the portfolio result and the short holding
  rule.
- `benchmark-comparison`: the benchmark setting, retrieving and caching benchmark prices from the provider,
  benchmark returns for arbitrary windows, and the excess per period, per instrument and per open lot.
- `performance-view`: how the Performance section presents periods, the value bridge, the instrument table,
  the contributors and the benchmark on the page.

### Modified Capabilities

- `breakdown-view`: the page has four sections (Performance, Exposure, Funds, Data quality) and the top bar
  links to all of them.
- `lens-job`: `check` reports the benchmark configuration, and the status file records the performance and
  benchmark state.

## Impact

- Code: `source/PpClient` and `source/PpModel` (three new GET endpoints), a new performance calculation in
  `core`, a new provider client for prices and FX in `provider`, `job/LensConfig`, `job/LensRun`,
  `job/StatusFile`, `job/RunState` and the cache, and `page` (new section, top bar, texts, script).
- Provider usage: one or two Eulerpool requests per run for the benchmark after the first fill, counted against
  the existing request budget and subject to the existing local storage confirmation.
- PP load: `timeWeighted` and `risk` metrics are the expensive part of `/performance/instruments`; they are
  requested once per period and only when the run recalculates.
- Docs: README (setting, benchmark recommendation, provider notice still applies), `release/THIRD-PARTY.md`
  only if a dependency is added (none planned).
