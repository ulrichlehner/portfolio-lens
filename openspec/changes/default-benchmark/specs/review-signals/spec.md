# Spec Delta

## MODIFIED Requirements

### Requirement: Signal kinds that cannot be evaluated
A signal kind whose input is missing SHALL be listed as not evaluated with the reason: no benchmark prices for
`behind-benchmark` and `return-for-risk`, fewer than two decomposed funds for `fund-duplication`, no look-through for
`held-via-funds`, and no trades for the performance and lot kinds. A missing benchmark SHALL be explained with the
same cause the Performance view gives: the benchmark is turned off, the provider key is missing, the local storage
confirmation is missing, the price currency is unknown, or the prices could not be loaded.

#### Scenario: No benchmark
- **WHEN** `LENS_BENCHMARK` is `none`
- **THEN** `behind-benchmark` and `return-for-risk` are listed as not evaluated because the benchmark is turned off, and the other kinds are evaluated.

#### Scenario: Benchmark without provider key
- **WHEN** no provider key is set
- **THEN** `behind-benchmark` and `return-for-risk` are listed as not evaluated because the benchmark needs a provider key.
