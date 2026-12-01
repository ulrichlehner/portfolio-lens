## MODIFIED Requirements

### Requirement: Views
The page SHALL present its content as the views Overview, Performance, Strategy, Signals, Breakdown, Funds and Data
quality, in this order. Signals is the view other requirements call the Review view, and Breakdown the one they call
the Exposure view; their address ids stay `review` and `exposure`. With scripts one view SHALL be shown at a time,
and Overview SHALL be shown when the address names no view.

#### Scenario: First opening
- **WHEN** the page is opened without an address fragment
- **THEN** the Overview view is shown and no other view is visible.

#### Scenario: Saved address of the Review view
- **WHEN** the page is opened with an address that names the view `review`
- **THEN** the Signals view is shown and its tab is selected.

#### Scenario: Strategy view
- **WHEN** the user selects the Strategy tab
- **THEN** the Strategy view is shown with its verdict first.
