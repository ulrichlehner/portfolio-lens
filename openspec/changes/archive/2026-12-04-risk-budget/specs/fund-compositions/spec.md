## ADDED Requirements

### Requirement: Benchmark composition
With a benchmark and provider data confirmed for local storage, Lens SHALL read the benchmark fund's composition with
one request at most every 30 days, counted against the request budget and validated like a held fund's, without
looking up its constituents. Lens SHALL keep only the largest constituent's name and weight, or that none was usable,
with the date. Without the confirmation Lens SHALL request nothing and delete what it kept.

#### Scenario: First read
- **WHEN** the benchmark's composition was never read
- **THEN** Lens requests it once and keeps the largest constituent with today's date.

#### Scenario: Kept answer
- **WHEN** the largest constituent was kept 12 days ago
- **THEN** Lens makes no composition request for the benchmark.

#### Scenario: No usable composition
- **WHEN** the provider has no usable composition for the benchmark fund
- **THEN** Lens keeps that answer for 30 days and the risk budget says that no composition is available.

#### Scenario: No confirmation
- **WHEN** `LENS_EULERPOOL_LOCAL_STORAGE_CONFIRMED` is not `true`
- **THEN** no composition of the benchmark is requested and the kept answer is deleted.

### Requirement: Benchmark composition kept apart
The benchmark's composition SHALL NOT enter the portfolio's look-through, exposures, overlaps or signals.

#### Scenario: Benchmark not held
- **WHEN** the benchmark's composition is read and the benchmark fund is not held
- **THEN** no exposure, overlap or signal of the portfolio changes.
