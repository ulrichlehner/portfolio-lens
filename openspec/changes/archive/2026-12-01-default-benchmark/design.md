# Design

## Context

`LensConfig` reads `LENS_BENCHMARK` into `Settings.benchmark()` as an `Optional<String>`. When it is empty, the
run sets `BenchmarkState.NOT_CONFIGURED`, makes no benchmark request, the Performance view says that a benchmark
can be set, and `ReviewSignals` reports `NO_BENCHMARK` for `behind-benchmark` and `return-for-risk`. The
Performance view already maps every `BenchmarkState` to its own text. The Review section maps `NO_BENCHMARK` to one
text for all states.

## Goals / Non-Goals

**Goals:** a benchmark without configuration, a way to turn it off, and a Review reason that names the cause.

**Non-Goals:** see the proposal's "Out of scope".

## Decisions

### D1. The default benchmark

`IE00BK5BQT80`, the Vanguard FTSE All-World UCITS ETF (USD) Accumulating.

- **Why:** it covers developed and emerging markets in one fund, so it fits a mixed portfolio better than a fund of
  one region. It reinvests its dividends, so its price return is a total return and can be compared with the
  time-weighted return of the portfolio. It is large and widely traded, so the provider is likely to have its
  prices. The tests already use it as the benchmark.
- **Alternative:** an MSCI ACWI ETF. It is similar, but the FTSE All-World includes small differences in coverage
  and has a larger accumulating share class.
- **Verification:** the provider's coverage of this ISIN is checked with a real run against the user's key
  (task 4.2).

### D2. Where the default is applied

In `LensConfig`: an absent or blank `LENS_BENCHMARK` gives `Optional.of(DEFAULT_BENCHMARK)`, and `none` in any
letter case gives `Optional.empty()`. Everything after the settings stays as it is: the run, the cache (a change of
the ISIN discards the cached series, as before), `BenchmarkState` and `status.json`. `NOT_CONFIGURED` then means
"turned off".

`Settings` records whether the benchmark is the default, so that `lens check` can say "Benchmark: default
IE00BK5BQT80" and the Performance view can name it as the default where it names the benchmark.

### D3. Review reason per cause

`ReviewSection` receives the `BenchmarkState` of the run and maps `NO_BENCHMARK` to one text per state, matching the
Performance view: turned off (with the hint to set `LENS_BENCHMARK`), no provider key, no confirmation, unknown
currency, prices unavailable. `STALE` and `OK` cannot occur without prices and fall back to a general text. The
`status.json` reason stays `no-benchmark`, because its fields are part of the public interface.

## Risks / Trade-offs

- [Users without the setting now cause benchmark requests] → only with a key and the confirmation, within the
  request budget and at most once per day, as for a configured benchmark. The README names the default and `none`.
- [The provider may not cover the default ISIN] → the state is `unavailable` and the page and the Review section say
  so. The real run in task 4.2 checks it.
- [A user may prefer a regional benchmark] → `LENS_BENCHMARK` still selects any ISIN.

## Migration Plan

None. A user with `LENS_BENCHMARK` set sees no change. A user without it gets the default on the next run.
Rollback is a revert of the pull request.

## Verification notes

- **Tests:** `scripts/dev.sh test` passes with 684 tests. Run tests that test other things set `LENS_BENCHMARK=none`,
  so they make no benchmark request.
- **Real run (task 4.2):** without `LENS_BENCHMARK` against the local PP, the run used `IE00BK5BQT80`, the benchmark
  state was `ok` with prices up to the last trading day, and `behind-benchmark` and `return-for-risk` were evaluated.
