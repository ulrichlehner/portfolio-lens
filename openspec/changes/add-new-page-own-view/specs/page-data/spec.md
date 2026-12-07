## ADDED Requirements

### Requirement: Benchmark weights
When the job holds a composition of the benchmark fund, the page data SHALL give each held company's weight in the
benchmark and the benchmark's split by line of business and by country, with the known share. The job SHALL derive
them from data it already holds, without a request, and SHALL NOT write the benchmark's constituents. Without a
benchmark composition these fields SHALL be empty.

#### Scenario: Benchmark composition stored
- **WHEN** a run holds the benchmark's composition and the person holds a company that is in it
- **THEN** that company's row has the benchmark weight, and a company not in the benchmark has a weight of zero.

#### Scenario: No benchmark composition
- **WHEN** `LENS_CORE` is set, so the benchmark composition is not read
- **THEN** the benchmark weights and split are empty and the run sends no extra request.

#### Scenario: Only held companies
- **WHEN** the benchmark holds companies the person does not hold
- **THEN** none of them appears by name or identifier in the page data.

### Requirement: Additive schema versions
A change that only adds fields SHALL raise the minor part of the schema version and describe the new fields in the
schema of its major version, which every minor version passes. The page SHALL read every version with the same major
part.

#### Scenario: Version 1.1.0
- **WHEN** the job writes benchmark weights
- **THEN** the page data has `schemaVersion` 1.1.0, passes `schema-1.json`, and the new page also shows page data of version 1.0.0.
