# Design

## Context

Lens reads `/version`, `/files`, `/holdings` and `/instruments` from PP, calculates the look-through and writes
one static page (`page/PageWriter`) plus `status.json`. A run is skipped when the input fingerprint
(`LensRun.fingerprint`) is unchanged; the fingerprint contains the holdings valuation date, so it changes at
least once a day. Provider requests go through `EulerpoolFundCompositionProvider` with a bearer token, are
admitted by `CompositionRequestBudget` (units in a rolling 24-hour window), and are allowed only with the local
storage confirmation. State and caches live in `LENS_CACHE_DIR`.

PP v1 offers what this change needs, checked against `openapi.yaml` at `rest-api-v1.0.0`:

- `GET /performance?openingDate&closingDate&reportingCurrency&costMethod`: `ttwror`, `irr` and a signed
  breakdown that adds up to the closing value.
- `GET /performance/instruments?...&taxesAndFees&metrics`: per instrument valuation, gains with currency
  components, income, expenses, `irr`, `ttwror`, `ttwrorAnnualized` and risk. Instruments sold in the period are
  included. `timeWeighted` and `risk` are the expensive groups.
- `GET /trades?grouping=per-lot&status&costMethod&taxesAndFees&reportingCurrency`: per lot `start`, `end`,
  `shares`, `entryValue`, `exitValue`, `profitLoss`, `return`, plus `warnings` for unreconcilable instruments.

PP has no price series endpoint, so the benchmark comes from Eulerpool. Its public documentation lists
`GET /api/1/etf/quotes/{identifier}?startdate&enddate` (milliseconds since 1970), which returns
`[timestamp, price]` pairs without a currency, and `GET /api/1/market/fx/{from}/{to}`. Data depth, adjustment,
currency and plan terms are not verified yet (see task group 1).

## Goals / Non-Goals

**Goals:**
- One additional PP round per recalculated run: one `/performance` and one `/performance/instruments` call per
  period, and one `/trades` call.
- Benchmark prices after the first fill cost one or two provider requests per day.
- All period data embedded in the page, so switching periods needs no request.

**Non-Goals:**
- No new calculation of returns that PP already provides. Lens computes only contributions, the reconciliation
  residual, benchmark returns and excesses.
- No intraday prices and no benchmark other than one ETF ISIN.

## Decisions

### D1 Periods and dates
Opening dates: YTD = 31 December of the previous year; 1Y and 3Y = the valuation date minus 1 or 3 years;
since first trade = the day before the earliest `start` in `/trades`. The closing date is the holdings valuation
date, so performance and exposure describe the same day. Alternative: let the user choose periods in a setting.
Rejected for now because fixed periods keep the page and the interface small. A setting can be added later as a
compatible change.

### D2 Request parameters
`costMethod=fifo`, `taxesAndFees=excluded` for instruments and trades. With costs excluded from the cost basis,
`gains` are gross and `expenses` hold all fees and taxes, so contribution = realized + unrealized + dividends −
fees − taxes counts each charge once. With `included`, trade charges would sit both in the gains and in
`expenses`. All metric groups are requested once per period.

### D3 Reconciliation residual
Performance-driven change = `closingValue − openingValue − netDeposits` from the aggregate breakdown. The
"Cash and other" amount = that change − Σ instrument contributions. It covers interest, account fees, currency
effects on cash and rounding. Alternative: hide the difference. Rejected because a table that does not add up
erodes trust in every other figure.

### D4 Holding windows and money excess
Each `per-lot` trade is a lot with its own window. For a period [O, C], a lot's window within the period is
[max(start, O), min(end or C, C)]. The capital at the window start is the lot's `entryValue` when it started
inside the period, otherwise its share of the instrument's opening value
(`openingValue × lot shares / shares held at O`). The benchmark gain of the lot is that capital × r_B(window).
The instrument's money excess = its contribution − Σ benchmark gains of its lots. Its holding window is
[earliest window start, latest window end] of its lots, which drives the instrument's r_B and the short holding
rule.

Alternative: a weight-based attribution w_i × (r_i − r_B). Rejected because the average weight needs a daily
value series that v1 does not publish per instrument, and money figures add up to the portfolio's excess
without approximation of weights.

Short positions (`direction: short`) have no entry value under some settings and are left out of the benchmark
comparison with a reason.

### D5 Benchmark prices and cache
New provider client next to the composition provider that reuses the transport, the bearer token handling, the
budget and the backoff. Cache file per ISIN and currency in `LENS_CACHE_DIR`, as a versioned JSON list of
`date, price` in the price currency plus the FX series when needed. A reader that finds an unknown version
discards the file and refetches. That satisfies the rule that a release reads the previous release's cache or
rebuilds it. The incremental request asks from the last cached day. Corrections of past prices by the provider
are picked up by a full refetch every 30 days.

The ISIN, the reporting currency and the latest benchmark day are part of the input fingerprint. A new benchmark
price therefore triggers recalculation once a day, the same rhythm as the holdings date.

### D6 Price currency
The quote response has no currency field. The currency of the ISIN's quote series is the `currency` field of
`GET /api/1/etf/profile/{ISIN}` (verified in the spike, see "Spike findings"). The profile is requested once
when the series is first fetched and again with each full refetch. A missing or malformed `currency` makes the
benchmark unavailable with the reason "unknown currency" (spec). Lens never assumes a currency. Quotes are
requested by ISIN, not by exchange ticker, because the ticker's currency would only be inferred from the
exchange name.

## Spike findings (task group 1)

Checked on 2026-11-30 with the user's key against a public accumulating ACWI ETF and a public distributing
all-world ETF. Payloads were kept in `scratch/` and deleted afterwards.

- History: both series start on 2020-01-02 and end at the last trading day, with about 250 prices per year,
  ascending, and no gap longer than 6 days. Windows opening before 2020 have no benchmark return (spec "Window
  before the price history").
- Timestamps are milliseconds at varying times of day (06:00 to 15:35 UTC). The price date is the UTC date of
  the timestamp.
- Adjustment: no day-to-day change above 15 % in either series, so no unadjusted split is visible. Neither
  series had a known split in the range, so split adjustment is not verified. A day-to-day change above 40 % is
  logged as a warning, and the cached series is refetched in full once.
- Currency: the profile of the accumulating ETF names GBP. Its ISIN series converted with the profile's
  exchange rate matches the same ETF's Xetra (EUR) series within 0.2 % on the same day. The ISIN series is
  therefore in the profile currency, which can differ from the currency an investor trades the ETF in.
- FX: `GET /api/1/market/fx/{from}/{to}?range=1m|3m|6m|1y|2y|5y|max` returns `[timestamp_ms, rate]` pairs. It
  has no start date, so the incremental FX fetch uses the shortest range that covers the days since the last
  cached rate, and a full fetch uses `max`.
- Requests per run: first fill = profile + quotes + FX (3), afterwards at most quotes + FX (2) per day, or
  quotes only (1) for a series in the reporting currency. Each counts one unit against the existing request
  budget, like a composition request.
- Plan terms: the API documentation states no unit costs or caching terms. Price data is provider data and
  falls under the existing local storage confirmation, with which the user confirms that their plan allows
  local storage (README notice). Lens does not verify the plan.

### D7 Page structure
A new Performance section is rendered first, with its own period tabs that reuse the chart tab pattern (keyboard
operable, kept in the address). Data for all periods is embedded as JSON. The 1-year view is rendered on the
server so the page works without scripts. Tables reuse the existing table, chip and type building blocks. Signs
are shown as text (`+`, `−`), and colour only supports them.

### D8 Failure isolation
Performance and benchmark are optional parts of a run. A PP error on `/performance*` or `/trades` that is not
an authentication or compatibility error is reported in the section and in `status.json`, and the rest of the
page is written. Authentication and version errors keep their current exit statuses.

## Risks / Trade-offs

- [Eulerpool prices may lack history, adjustment or a currency] → Task group 1 is a spike that verifies this
  before any code. If the result contradicts D5 or D6, the artifacts are updated first.
- [`/performance/instruments` with all metrics is slow for large files and long periods] → One call per period
  and only on recalculation. Run time is measured in the integration check, and if needed the 3Y and
  since-first-trade periods request `risk` lazily in a later change.
- [Price-only benchmark understates distributing ETFs] → Stated on the page and in the README with the
  recommendation of an accumulating ETF.
- [Lot capital for lots carried into a period is approximated by share count] → Exact for FIFO lots of one
  instrument at one price, which is what the opening value is. Documented in the page explanation.
- [Users read the excess as advice] → Texts state measurements only (spec "Facts without recommendations").
- [Page size grows with four periods of instrument rows] → Instruments number in the tens to low hundreds. The
  existing page size test is extended with performance data.

## Migration Plan

Additive. Without `LENS_BENCHMARK` the page gains the Performance section without benchmark columns. Rollback
is the previous release: it ignores the new setting and the new cache files.

## Open Questions

- Default benchmark suggestion in the README: name a well-known accumulating ACWI ETF by its public ISIN, or
  describe the criteria only. This does not change specs or tasks.

## Integration run (task 9.2)

On 2026-11-30 against a local PP 0.90.0 (REST API 1.0.0) with a benchmark configured:

- `check` passed and reported the benchmark as configured with a well-formed ISIN.
- The first run took 14 s end to end, about 6 s of it for the performance and trade reads of four periods.
  It made 49 provider and register requests in total, including the benchmark's first fill, and wrote the
  page with the state "performance ok, benchmark ok".
- A second run right after it was skipped and made no provider request.
- The page has the four sections and four period tabs, embeds the period data, and contains no
  `NaN`, `undefined` or `null` text. Its size was 2.2 MB.
