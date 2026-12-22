## ADDED Requirements

### Requirement: Provider wait belongs to the key
A wait that the provider asked for SHALL hold across runs for the key that caused it. A changed key SHALL end the wait
and SHALL NOT give back used request units.

#### Scenario: New key during a wait
- **WHEN** the provider asked Lens to wait until 2027-01-01 and the person sets another key on 2026-12-22
- **THEN** the next run asks the provider with the new key.

#### Scenario: Same key during a wait
- **WHEN** the provider asked Lens to wait until 2027-01-01 and a run on 2026-12-22 has the same key
- **THEN** the run sends the provider no request.
