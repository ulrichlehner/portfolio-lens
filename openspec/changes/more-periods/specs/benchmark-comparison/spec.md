## MODIFIED Requirements

### Requirement: Benchmark price cache
Lens SHALL keep the benchmark's daily prices, exchange rates and name in the cache directory and SHALL request only
the most recent days not yet cached, at most once per calendar day. A change of the benchmark ISIN or of the
reporting currency SHALL discard the cached series. A cache without a name SHALL stay usable.

#### Scenario: Second run on the same day
- **WHEN** a run already fetched the benchmark prices today
- **THEN** the next run that day makes no benchmark request and uses the cache.

#### Scenario: Benchmark changed
- **WHEN** `LENS_BENCHMARK` changes to another ISIN
- **THEN** the cached series of the previous ISIN is discarded and the full history of the new one is requested.

#### Scenario: Cache of the previous release
- **WHEN** the cache was written by a release that kept no name
- **THEN** its prices are used, the next update requests the profile once, and the name is stored with the prices.

## ADDED Requirements

### Requirement: Benchmark name
Lens SHALL name the benchmark on the page with the name from the provider's profile response, which it requests
for the price currency on every full refetch, followed by its ISIN. Without a name it SHALL show the ISIN. Reading
the name SHALL NOT add a provider request, except one profile request when the cache holds no name yet.

#### Scenario: Name available
- **WHEN** the profile response of the benchmark ISIN contains a name
- **THEN** the Overview lead card and the Performance benchmark figure show that name and the ISIN.

#### Scenario: No name
- **WHEN** the profile response contains no name
- **THEN** the page names the benchmark by its ISIN, as before.
