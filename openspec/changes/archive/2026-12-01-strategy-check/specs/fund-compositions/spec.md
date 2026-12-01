## ADDED Requirements

### Requirement: Fund running costs
Lens SHALL read the running cost (TER) of each held fund and of the benchmark from the provider's fund profile, with
the identifier as the only request content, and SHALL keep it in the cache directory, asking again at most every
30 days. A missing or invalid value SHALL leave the TER unknown, and the Strategy view SHALL name the fund whose TER
is unknown instead of assuming zero.

#### Scenario: TER cached
- **WHEN** a later run finds the fund's TER in the cache, fetched less than 30 days ago
- **THEN** it makes no profile request for that fund.

#### Scenario: Unknown TER
- **WHEN** the profile has no TER for a fund
- **THEN** the running-cost part of the cost of activity leaves that fund out and names it.
