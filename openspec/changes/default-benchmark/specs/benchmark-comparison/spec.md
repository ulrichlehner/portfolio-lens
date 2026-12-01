# Spec Delta

## MODIFIED Requirements

### Requirement: Benchmark setting
Lens SHALL read the benchmark from the setting `LENS_BENCHMARK` as an ISIN. Without the setting, Lens SHALL use the
default benchmark `IE00BK5BQT80`. The value `none`, in any letter case, SHALL turn the benchmark off: no benchmark
SHALL be used and no benchmark request SHALL be made. Any other value that is not a well-formed ISIN SHALL be a
configuration error naming the setting.

#### Scenario: No benchmark configured
- **WHEN** `LENS_BENCHMARK` is not set, and the provider key and the local storage confirmation are set
- **THEN** the run compares the portfolio with the default benchmark `IE00BK5BQT80`.

#### Scenario: Benchmark turned off
- **WHEN** `LENS_BENCHMARK` is `none`
- **THEN** the run makes no benchmark request and the page states that a benchmark can be set with `LENS_BENCHMARK`.

#### Scenario: Malformed ISIN
- **WHEN** `LENS_BENCHMARK` is `ACWI`
- **THEN** the run stops with a configuration error naming `LENS_BENCHMARK`.
