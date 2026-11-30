# Spec Delta

## MODIFIED Requirements

### Requirement: Page sections
The page SHALL present its content in six views in this order: Overview, Performance, Review, Exposure, Funds and Data quality, as defined in `page-views`. Each view SHALL have a visible heading. The top bar SHALL link to each view, and following a link SHALL show that view with its heading visible below the bar. Without scripts all six views SHALL be shown one below the other.

#### Scenario: Jump to the funds
- **WHEN** the user activates the Funds tab in the top bar while the Exposure view is shown
- **THEN** the page shows the Funds view with its heading visible below the bar.

#### Scenario: Section order
- **WHEN** the page is opened with scripts disabled and shows a result
- **THEN** the overview comes first, the performance key figures and instrument table second, the review signals third, the exposure summary, charts and table fourth, the fund table and the overlap matrix fifth, and the coverage bar and the data status sixth.

#### Scenario: No fund held
- **WHEN** the portfolio holds no fund
- **THEN** the Funds view states that no fund is held and shows neither a table nor a matrix.

#### Scenario: No performance data
- **WHEN** the file contains no trade
- **THEN** the Performance view states that there is no performance to show yet, the Review view lists the performance and lot signal kinds as not evaluated, and the other views are shown as before.

### Requirement: Top bar
The page SHALL show a bar that stays at the top of the viewport while scrolling. It SHALL contain the view tabs, the valuation date, the generation time and the staleness notice, and nothing that affects only one view. The selected view SHALL follow below the bar and SHALL scroll with the page.

#### Scenario: Scrolled down
- **WHEN** the user has scrolled to the end of the Exposure table
- **THEN** the view tabs are visible without scrolling back.

#### Scenario: No application link configured
- **WHEN** an application link is configured or not
- **THEN** the bar contains no application link and no placeholder for it.

#### Scenario: Controls of one view
- **WHEN** the Overview view is shown
- **THEN** the bar contains neither the grouping selector, the company search nor the period tabs.

### Requirement: Self-contained static page
The Breakdown SHALL be one HTML file with inline styles, server-rendered SVG charts, embedded result data and inline scripts. It SHALL load nothing from the network. Without scripts it SHALL still show every view: the overview, the performance figures, the review signals, the summary, the Company charts, the largest company rows of the table, the fund table, the overlap matrix, the coverage bar and the data status.

#### Scenario: Opened offline
- **WHEN** the page is opened from disk without network access
- **THEN** it renders completely and the browser requests no other resource.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** all views are shown below each other, the Exposure view shows the Company grouping with its treemap and its bar chart below each other and its 200 largest company rows with their contributions, and only view switching, grouping, chart tabs, period and sub-tabs, treemap levels, search, sorting, further rows and linked selection are unavailable.
