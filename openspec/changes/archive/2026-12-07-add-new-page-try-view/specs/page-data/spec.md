## ADDED Requirements

### Requirement: Running cost per fund
The page data SHALL give the running cost (TER) of each held fund whose running cost Lens knows, with its uuid and
name, and SHALL add no request to Portfolio Performance or a provider for it.

#### Scenario: One fund unknown
- **WHEN** the person holds two funds and Lens knows the running cost of one
- **THEN** the page data lists that one fund with its running cost.
