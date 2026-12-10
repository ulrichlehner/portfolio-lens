## ADDED Requirements

### Requirement: Highest prices across runs
A run SHALL keep, for each held instrument, the highest price per share it has seen in the price history and in
earlier runs, in `highs.json` in the cache directory, by instrument id, without shares, values or names. A position
no longer held SHALL be dropped from the file. An unreadable file SHALL count as empty and SHALL NOT fail the run.

#### Scenario: Higher price in an earlier run
- **WHEN** an earlier run saw a price of 130 and today's history peaks at 120
- **THEN** the position's highest price in the page data is 130.
