## MODIFIED Requirements

### Requirement: Views
The page SHALL present its content as the views Overview, Performance, Signals, Breakdown, Funds and Data quality,
in this order. Signals is the view other requirements call the Review view, and Breakdown the one they call the
Exposure view; their address ids stay `review` and `exposure`. With scripts one view SHALL be shown at a time, and
Overview SHALL be shown when the address names no view.

#### Scenario: First opening
- **WHEN** the page is opened without an address fragment
- **THEN** the Overview view is shown and no other view is visible.

#### Scenario: Saved address of the Review view
- **WHEN** the page is opened with an address that names the view `review`
- **THEN** the Signals view is shown and its tab is selected.

### Requirement: View navigation
The top bar SHALL offer one tab per view, operable by keyboard, exposing the selected tab to assistive
technology. The Signals tab SHALL show the number of signals that fired as a badge, and no badge without signals.
Every link on the page that leads to content of another view SHALL switch to that view and bring the target into
view below the top bar.

#### Scenario: Follow the data quality line
- **WHEN** the user activates the data quality line in the Overview view
- **THEN** the Data quality view is shown with its heading visible below the top bar.

#### Scenario: Signal chip
- **WHEN** the user activates a signal chip in the Performance instrument table
- **THEN** the Signals view is shown and the signal is in view and marked as selected.

#### Scenario: Signal badge
- **WHEN** 15 signals fired
- **THEN** the Signals tab shows "15" in a round badge in the accent colour, and the tab's name keeps its place.

## ADDED Requirements

### Requirement: One tab design
View tabs, period tabs, sub-tabs and chart tabs SHALL share one design: the text of the first tab SHALL start at
the left edge of the content below, the selected tab SHALL be marked by the accent underline and the text colour
only, and selecting or hovering a tab SHALL NOT change the width or position of any tab.

#### Scenario: Selecting a tab
- **WHEN** the user selects the Performance tab after the Overview tab
- **THEN** no tab moves or changes width, and the text of the Overview tab starts at the left edge of the view heading.
