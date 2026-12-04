## ADDED Requirements

### Requirement: Register lookup for identity
With register lookups switched on, the register SHALL be asked for the 500 largest companies by value, whatever
their ISIN prefix or profile, so that their legal entity identifier is known. Answers SHALL be kept and refreshed as
other register data.

#### Scenario: Company with a profile country
- **WHEN** one of the 500 largest companies has a US ISIN and a provider profile with a country
- **THEN** the register is asked for its ISIN once in 30 days.

#### Scenario: Smaller company
- **WHEN** a company ranks below the 500 largest
- **THEN** the register is not asked for it for its identity.
