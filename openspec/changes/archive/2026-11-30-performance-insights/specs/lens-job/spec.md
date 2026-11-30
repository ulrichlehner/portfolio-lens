# Spec Delta

## MODIFIED Requirements

### Requirement: Check command
Lens SHALL provide a `check` command that validates the configuration and PP access, reports the PP API version, the selected file and whether a provider key and the local storage confirmation are set, reports whether a benchmark is configured and whether its ISIN is well-formed, and SHALL make no provider request and write no page.

#### Scenario: Check with missing token
- **WHEN** `check` runs without a configured PP token
- **THEN** it reports the missing setting by name and exits with a nonzero status.

#### Scenario: Check with key but without confirmation
- **WHEN** `check` runs with a provider key configured and `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED` not set to `true`
- **THEN** it states that the key has no effect until `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED=true` is set and exits with the configuration error status.

#### Scenario: Check with benchmark but without key
- **WHEN** `check` runs with `LENS_BENCHMARK` set and no provider key
- **THEN** it states that the benchmark needs a provider key and the local storage confirmation, and makes no provider request.

## ADDED Requirements

### Requirement: Performance and benchmark status
The status file SHALL contain a `performance` object with the state and the available periods, and a `benchmark`
object with the state, the reason when unavailable and the date of the last cached price. Neither SHALL contain
amounts, returns, holdings or the benchmark ISIN.

#### Scenario: Benchmark unavailable
- **WHEN** a run could not obtain benchmark prices and has none cached
- **THEN** the status file reports the benchmark as unavailable with the reason and the run result is `written`.

#### Scenario: No benchmark configured
- **WHEN** `LENS_BENCHMARK` is not set
- **THEN** the status file reports the benchmark state as not configured.

### Requirement: Performance in the log
A run that reads performance SHALL log one INFO line with the number of periods evaluated, the number of
instruments, the number of trade warnings and the benchmark state, without amounts, returns or names.

#### Scenario: Normal run with benchmark
- **WHEN** a run evaluates four periods with a benchmark
- **THEN** the log contains one line naming four periods, the instrument count, the warning count and the benchmark state, and no figure of the portfolio.
