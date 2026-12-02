## MODIFIED Requirements

### Requirement: Benchmark name
Lens SHALL name the benchmark on the page with the name from the provider's profile response, which it requests
for the price currency on every full refetch, followed by its ISIN. Without a name it SHALL show the ISIN. Reading
the name SHALL NOT add a provider request, except one profile request a day at most while the cache holds no name.

#### Scenario: Name available
- **WHEN** the profile response of the benchmark ISIN contains a name
- **THEN** the Overview lead card and the Performance benchmark figure show that name and the ISIN.

#### Scenario: No name
- **WHEN** the profile response contains no name
- **THEN** the page names the benchmark by its ISIN, as before.

#### Scenario: Name asked again
- **WHEN** the cache holds an empty name that was asked yesterday and the profile now contains a name
- **THEN** the run asks the profile once, stores the name and the page shows it; a second run on the same day asks no profile.
