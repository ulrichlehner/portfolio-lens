# Proposal

## Why

Since the first trade, Lens compares only part of the capital with the benchmark and gold. The provider's price
history of every ETF starts on 2020-01-02, so a lot bought earlier has no benchmark return, and the whole
instrument drops out of the comparison (spec "Portfolio against the benchmark before taxes": only instruments whose
every lot can be compared count). A portfolio that started before 2020 sees "compares {share} of the invested
capital", and the dropped instruments are exactly the oldest decisions. An independent check of a real portfolio
gave a similar total, but only by chance: the dropped instruments pulled in both directions.

The end of the comparison was fixed in change `comparison-date`: the portfolio and its yardsticks end on the same
day. This change fixes the start in the same way.

## What Changes

- Since the first trade, when the first trade is older than the first price day of the yardsticks, the comparison
  with the benchmark and gold opens on the **comparison start**: the first day on which every compared yardstick has
  a price. Positions held on that day enter with their value on that day, like positions held at the start of the
  1, 3 or 5 year periods do now. Every instrument held from the comparison start on is compared, so the compared
  share reaches 100% unless a lot is excluded for another reason.
- The portfolio's own figures since the first trade (PP's time-weighted return and IRR, value bridge, contributions)
  stay over the whole history. Only figures compared with a yardstick use the comparison start.
- The lead card on the Overview and in the Strategy view name the comparison start when it is later than the
  first trade: "Compared from 2020-01-02, the first day with benchmark prices; positions held then count at their
  value on that day."
- After taxes, a comparison that opens on the comparison start uses the basis of a shorter period (spec "Taxes in a
  shorter period"), and the page says so.
- Lens requests benchmark and gold prices from 2000-01-01 instead of 2020-01-01, so a longer provider history is
  used as soon as the provider offers it.
- `status.json`: the `benchmark` and `gold` objects get `firstPriceDate`, the oldest cached price day (additive).
- README: describe the comparison start, the new field and the reason.

Out of scope:
- A stand-in series for the years before the benchmark's history (for example the distributing share class of the
  same index). No source available to Lens offers it: the provider's history of every ETF starts on 2020-01-02 and
  has no dividends, and PP's REST API v1 has no price history. It can be added later if a source appears.
- Instruments closed before the comparison start. They have no window in the comparison and are not part of the
  compared capital.
- The 1, 2, 3, 5 and 10 year periods and year to date. They already open after 2020-01-02 or are not available.
- Taxing the benchmark's yearly deemed income in Austria, and the time value of taxes paid early. Both are small and
  belong to a change of the after-tax model.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `benchmark-comparison`: new requirement "Comparison start"; "Portfolio against the benchmark before taxes" counts
  lots from the comparison start; "Benchmark price cache" requests the history from 2000-01-01; "Excess
  before and after taxes" applies only when the comparison starts at the first trade.
- `gold-comparison`: gold follows the comparison start; the `gold` object gets `firstPriceDate`.
- `lens-job`: the `benchmark` object in `status.json` gets `firstPriceDate`.

## Impact

- Code: `PerformancePeriods` or `LensRun` (an extra PP read of the window from the comparison start to the
  comparison date, with instruments), `BenchmarkComparison` (use it for the since-first-trade comparison),
  `BenchmarkRefresher` (history start), `StatusFile`, the lead card, Strategy and Performance page sections.
- PP: two more GET requests per run (performance and instruments for one window) when the first trade is older than
  the comparison start. No new provider requests; the full refetch every 30 days asks for a longer range.
- Public interface: additive `status.json` fields, no new setting. Semantic version: MINOR.
- Cache: unchanged format; the next full refetch replaces the history.
