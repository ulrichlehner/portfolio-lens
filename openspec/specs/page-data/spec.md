# page-data Specification

## Purpose
Gives every figure the page shows a home as data, so that pages and backends can change without changing a figure by
accident.

## Requirements

### Requirement: Page data file
A run that writes `index.html` SHALL also write `lens-data.json` to the same directory, from the same inputs, and
replace both atomically. A run that writes no page SHALL leave the previous page data in place.

#### Scenario: Run writes the page
- **WHEN** a run writes `index.html`
- **THEN** `lens-data.json` is written next to it and holds the same `generatedAt`.

#### Scenario: Failed run
- **WHEN** a run fails before it writes the page
- **THEN** the previous `lens-data.json` stays unchanged.

### Requirement: Facts, not markup
The page data SHALL hold amounts as numbers with their currency, shares and returns as decimal fractions, dates in ISO
8601, and instruments by ISIN and name. It SHALL hold no HTML, no formatted numbers and no wording of the page.

#### Scenario: A return
- **WHEN** the portfolio returned 4.04% in a period
- **THEN** the page data holds `0.0404` for it, not `"+4.04%"`.

### Requirement: Schema version
The page data SHALL carry a `schemaVersion`. A JSON Schema for each version SHALL be kept in the repository, and every
page data the job writes SHALL pass it. A change that removes or changes the meaning of a field SHALL raise the major
part of the schema version.

#### Scenario: Output passes the schema
- **WHEN** a test run of a synthetic portfolio writes page data
- **THEN** it passes the schema of its `schemaVersion`.

### Requirement: Named comparison instruments
Each comparison instrument (the benchmark and gold) SHALL appear with its role, ISIN, display name and kind of return
(price or total return).

#### Scenario: Benchmark
- **WHEN** the benchmark is configured
- **THEN** the page data names it with role `benchmark`, its ISIN and the fund's name.

### Requirement: Privacy
The page data SHALL hold no PP token, provider key, cache path or other secret, and SHALL be written with the same file
permissions as `index.html`.

#### Scenario: Secrets
- **WHEN** a run uses a PP token and an Eulerpool key
- **THEN** neither appears in `lens-data.json`.

### Requirement: Golden files
For each synthetic test portfolio, the expected page data SHALL be kept as a golden file. A test SHALL fail when a run
produces page data that differs from it, and SHALL show the first differing paths.

#### Scenario: A figure changes
- **WHEN** a code change alters one return of the large synthetic portfolio
- **THEN** the golden test fails and names the path of that return.

### Requirement: Parity with the page
Every figure that the classic page (`lens-classic.html`, or `index.html` in a build without the new page) shows for a
synthetic portfolio SHALL be derivable from its page data. A test SHALL compare them and fail on a figure that the
page shows and the page data lacks.

#### Scenario: Complete page data
- **WHEN** the parity test reads the classic page and the page data of the large synthetic portfolio
- **THEN** it finds every figure of the page in the page data.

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

### Requirement: Gap per stretch
For each period with a benchmark comparison, the page data SHALL give the gap before taxes of each stretch: quarters
for periods of a year or less, calendar years otherwise, the first and last cut to the period. Each stretch SHALL
carry its dates and whether it is partial. Without a benchmark the stretches SHALL be empty.

#### Scenario: One year
- **WHEN** a run compares the last 12 months with the benchmark
- **THEN** that period has stretches of up to five quarters, cut to the window, each with its gap in euros.

### Requirement: Fund fees a year
With the benchmark's running costs known, the page data SHALL give the fund fees a year of the held funds at today's
values, the same for the same money in the benchmark, and the funds whose running costs are unknown. It SHALL add no
request to Portfolio Performance or a provider.

#### Scenario: Funds and shares
- **WHEN** the person holds two funds with known running costs and one share
- **THEN** the portfolio's fees are the two funds' costs times their values, and the share adds nothing.

### Requirement: Running cost per fund
The page data SHALL give the running cost (TER) of each held fund whose running cost Lens knows, with its uuid and
name, and SHALL add no request to Portfolio Performance or a provider for it.

#### Scenario: One fund unknown
- **WHEN** the person holds two funds and Lens knows the running cost of one
- **THEN** the page data lists that one fund with its running cost.

### Requirement: Shares and prices
The page data SHALL carry, for each held instrument, its ISIN when PP knows one, the number of shares, the last
price with its date, its month-end prices since its first open lot and its highest price since then, and the cash of the portfolio's accounts when PP reports it, as an additive schema version.

#### Scenario: Fund held
- **WHEN** a fund is held with 12.5 shares at a last price of 98.40
- **THEN** its entry carries `shares` 12.5, `price` 98.40 and the price date.

### Requirement: Search identifiers
The page data SHALL give for each company the ISINs, stock symbols and WKNs that Lens knows from its contributions and
merged listings, and for each held position its stock symbol and WKN, as an additive schema version. Lists SHALL be
sorted and free of repeats, and empty where nothing is known. The job SHALL add no request to Portfolio Performance or
a provider for them.

#### Scenario: Two share classes
- **WHEN** two listings with different symbols count as one company
- **THEN** the company's entry lists both symbols and both ISINs.

#### Scenario: No symbol known
- **WHEN** neither the fund data nor Portfolio Performance has a symbol for a company
- **THEN** its list of symbols is empty and the run sends no request for one.

### Requirement: Figures of today
The page data SHALL carry, as an additive schema version, for the held funds and shares without cash: the value, the
last price day, the gain, opening value and money added per period up to the valuation date, the parts of the gain since
the first trade, the return a year or the reason it is missing, the value and the money put in per day of the series,
and per holding its change of the last price day and its cost. It SHALL send no provider request for them.

#### Scenario: Old benchmark prices
- **WHEN** the newest benchmark price is two weeks older than the holdings valuation date
- **THEN** these figures still run to the valuation date.

#### Scenario: Performance not available
- **WHEN** PP cannot deliver the performance data
- **THEN** the page data still holds the value and the prices of the holdings, and marks the other figures as missing.
