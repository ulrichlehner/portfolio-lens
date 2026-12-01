## MODIFIED Requirements

### Requirement: Grouping selector
The Exposure view SHALL offer a "Group by" selector with Company, Country, Region, Sector, Industry, Currency and
Revenue region. Company SHALL be the default. The selection SHALL be kept in the page address, so that reloading
or sharing the address keeps it, and the view heading and the page title SHALL name the selected grouping.

#### Scenario: Switch to country
- **WHEN** the user selects Country
- **THEN** the table, treemap and bar chart show countries, using the data embedded in the page only, and the heading and the page title name "Exposure by Country (headquarters)".

#### Scenario: Reload
- **WHEN** the user reloads the page after selecting Sector
- **THEN** the page shows the Sector grouping.

### Requirement: Chart tabs
The chart pane SHALL offer the chart kinds Treemap and Top 20 as tabs and SHALL show one of them at a time, Treemap
first. On a window at least 960 CSS pixels high and 1100 wide it SHALL instead show both charts below each other
without tabs. The selected chart kind SHALL be kept when the grouping changes and in the page address. The tabs
SHALL be operable by keyboard and expose which one is selected. An address that names the overlap chart kind SHALL
show the Treemap tab.

#### Scenario: Switch to the overlap matrix
- **WHEN** the user looks for the overlap matrix in the chart pane
- **THEN** the chart pane offers no Overlap tab, and the matrix is shown in the Funds section that the top bar links to.

#### Scenario: Grouping change keeps the tab
- **WHEN** the Top 20 tab is selected and the user changes the grouping from Company to Sector
- **THEN** the chart pane shows the bar chart of the largest sectors.

#### Scenario: Reload
- **WHEN** the user reloads the page with the Top 20 tab selected
- **THEN** the page shows the Top 20 tab again.

#### Scenario: Address of an earlier page
- **WHEN** the page is opened with an address that names the overlap chart kind
- **THEN** the chart pane shows the Treemap tab of the grouping in the address.

#### Scenario: Tall window
- **WHEN** the Exposure view is shown in a window 1440 by 1000 pixels
- **THEN** the chart pane shows the treemap and the Top 20 chart below each other, no tabs, and stays in view while the table scrolls.

### Requirement: Overlap chart
The Funds section SHALL show an overlap matrix with each pair of decomposed funds once, as the lower triangle of a
fund matrix. Each cell SHALL show the overlap percentage and the number of shared companies, shaded by size, in a
text colour readable on its shade. Fund labels SHALL use the label size. Its tooltip SHALL name both funds, these two
values and the five largest shared companies. With fewer than two decomposed funds, the section SHALL show a short
message instead. The matrix SHALL NOT depend on the selected grouping.

#### Scenario: Two decomposed funds
- **WHEN** the portfolio holds two decomposed funds
- **THEN** the overlap matrix shows one cell for the pair with its overlap and shared company count.

#### Scenario: Single fund
- **WHEN** only one fund is decomposed
- **THEN** the Funds section states that at least two decomposed funds are needed.

#### Scenario: Grouping change
- **WHEN** the user changes the grouping from Company to Sector
- **THEN** the overlap matrix is unchanged.

### Requirement: Data quality warning
The state of the data quality line SHALL be a warning only when a lookup failed, a composition was rejected, a held
fund has no usable composition, a held security cannot be valued in the reporting currency, or the unresolved value
is 1 percent of the securities value or more. An unresolved value above zero and below 1 percent SHALL be a note
without the warning marker. The warning SHALL name the first case that applies. Unvalidated weights SHALL NOT raise a
warning by themselves.

#### Scenario: Unvalidated weights only
- **WHEN** every held fund is looked through, nothing failed, the unresolved value is zero and the provider weights are not validated
- **THEN** the line carries no warning marker, and the Data quality section explains that the weights are not validated.

#### Scenario: Failed lookup
- **WHEN** the lookup of one fund failed
- **THEN** the line carries a warning marker and names the failed lookup.

#### Scenario: Unresolved value
- **WHEN** no lookup failed and 0.5 percent of the securities value is unresolved
- **THEN** the line carries no warning marker and names the unresolved value as a note.

#### Scenario: Large unresolved value
- **WHEN** no lookup failed and 2 percent of the securities value is unresolved
- **THEN** the line carries a warning marker and names the unresolved value.
