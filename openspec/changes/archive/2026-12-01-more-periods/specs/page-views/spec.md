## MODIFIED Requirements

### Requirement: Stable layout across views
Switching views, periods or sub-tabs, sorting a table and opening a row SHALL NOT change the position or width of
table columns and SHALL NOT move content above the element the user acted on. A period built on demand MAY change
the height of the content below the period selector. Showing or hiding the scrollbar SHALL NOT shift the page
horizontally.

#### Scenario: Period switch
- **WHEN** the user switches the Performance view from 1 year to 3 years
- **THEN** every column of the instrument table keeps its position and width, and the toolbar and key figures do not move.

#### Scenario: View switch
- **WHEN** the user switches from Overview, which fits the viewport, to Exposure, which scrolls
- **THEN** the top bar and the view tabs keep their horizontal positions.

## ADDED Requirements

### Requirement: Periods within the page size
The page SHALL carry every available period within the page size limits of the large portfolio test, 30,000
elements and 3 MB. Only the default period SHALL be rendered as markup; the others SHALL be embedded as data and
built by the script when selected, with the same figures, tables and charts the server renders.

#### Scenario: Seven periods of a large portfolio
- **WHEN** a portfolio of 200 instruments has all seven periods available
- **THEN** the page stays below 30,000 elements and 3 MB, and selecting 10 years shows its key figures, instrument table, bridge, kinds and rankings.

#### Scenario: Same output as the server
- **WHEN** the script builds the default period from its embedded data
- **THEN** its key figures, table rows and chart styles equal the markup the server rendered for that period.
