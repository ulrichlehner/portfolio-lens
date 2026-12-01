# Proposal

## Why

Without `LENS_BENCHMARK`, Lens compares nothing with the market: the Performance view shows no benchmark return and
the Review kinds "Behind the benchmark" and "Return for the risk taken" are not evaluated. A user who has set the
provider key and the local storage confirmation still has to pick an ETF before these features work. Lens should
work with as little configuration as possible.

The Review section also gives one reason for every missing benchmark ("no benchmark is configured or available"),
although the run knows whether the setting, the key, the confirmation or the prices are missing.

## What Changes

- Without `LENS_BENCHMARK`, Lens uses a default benchmark: the Vanguard FTSE All-World UCITS ETF (USD) Accumulating,
  ISIN `IE00BK5BQT80`, a broad world equity ETF that reinvests its dividends.
- `LENS_BENCHMARK=none` turns the benchmark off. An ISIN still selects another benchmark.
- The provider conditions stay: benchmark prices are requested only with the provider key and the local storage
  confirmation.
- The Review section names why a benchmark kind is not evaluated, with the same causes as the Performance view: the
  benchmark is turned off, the provider key is missing, the confirmation is missing, the price currency is unknown,
  or the prices could not be loaded.
- `lens check` reports the default benchmark as such.
- `docs/lens.env.example` and the README list `LENS_BENCHMARK` with its default and `none`.

This is a `feat` and releases a MINOR version. The meaning of `LENS_BENCHMARK` without a value changes from "no
benchmark" to "the default benchmark". It stays compatible: every value that was valid before keeps its meaning,
and a user who wants no benchmark sets `none`.

### Out of scope

- Choosing the benchmark from the portfolio's holdings or currency.
- Several benchmarks or a benchmark per instrument.
- Defaults for the provider key or the local storage confirmation, which the user must set for licensing reasons.
- Changes to the benchmark calculations, the cache format or the `status.json` fields.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `benchmark-comparison`: the requirement "Benchmark setting" adds the default benchmark and `none`.
- `review-signals`: the requirement "Signal kinds that cannot be evaluated" names the cause of a missing benchmark.

## Impact

- Code: `job/LensConfig` (default and `none`), `job/Main` (check output), `page/ReviewSection`, `page/PageWriter`,
  `page/Texts`.
- Status file: `benchmark.state` is `not-configured` only with `none`. No field changes.
- Requests: a user with a key and the confirmation and without `LENS_BENCHMARK` now gets benchmark price requests
  within the request budget, at most once per day.
- Docs: README settings table, `docs/lens.env.example`.
