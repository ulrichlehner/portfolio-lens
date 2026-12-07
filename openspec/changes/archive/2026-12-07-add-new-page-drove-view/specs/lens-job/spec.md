## ADDED Requirements

### Requirement: Performance per stretch
The job SHALL ask Portfolio Performance for the performance of each stretch with the same read-only request it uses
for whole periods, and SHALL run the same money comparison on it. A stretch Portfolio Performance cannot answer SHALL
be left out and the period's stretches marked partial; it SHALL NOT fail the run.

#### Scenario: Stretch not answered
- **WHEN** Portfolio Performance answers one stretch with an error
- **THEN** the run succeeds, that stretch is missing, and the others are written.

#### Scenario: Requests
- **WHEN** a run compares three years
- **THEN** it sends one performance request per calendar year in the window, all GET, to the local API only.
