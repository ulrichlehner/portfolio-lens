## MODIFIED Requirements

### Requirement: Grouping selector
The Breakdown view SHALL offer a "Group by" selector with Company, Country, Region, Sector, Industry, Currency and
Revenue region. Company SHALL be the default. The selection SHALL be kept in the page address, so that reloading
or sharing the address keeps it, and the view heading and the page title SHALL name the selected grouping.

#### Scenario: Switch to country
- **WHEN** the user selects Country
- **THEN** the table, treemap and bar chart show countries, using the data embedded in the page only, and the heading and the page title name "Breakdown by Country (headquarters)".

#### Scenario: Reload
- **WHEN** the user reloads the page after selecting Sector
- **THEN** the page shows the Sector grouping.
