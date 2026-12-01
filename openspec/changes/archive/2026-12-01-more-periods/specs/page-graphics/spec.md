## MODIFIED Requirements

### Requirement: Charts without scripts
Charts of the default period and of the Review view SHALL be rendered on the server and SHALL be complete without
scripts. Charts of the other periods SHALL be built by the script from data embedded in the page. Charts that depend
on the period SHALL follow the selected period like the rest of the Performance and Overview figures.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** every chart of the 1-year period and of the Review view is shown.

#### Scenario: Another period
- **WHEN** the user selects 2 years with scripts enabled
- **THEN** the value bridge, the contribution bars and the Overview charts show the 2-year figures.
