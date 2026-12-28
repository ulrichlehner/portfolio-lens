## ADDED Requirements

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
