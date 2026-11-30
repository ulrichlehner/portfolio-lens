# Spec Delta

## MODIFIED Requirements

### Requirement: Largest contributors
The Overview view SHALL name the five largest positive and the five largest negative money contributors of the
period selected in the Performance view, and with a benchmark the five largest positive and negative money
excesses, and SHALL state the period. Short holdings SHALL NOT be ranked.

#### Scenario: Short holding with a large gain
- **WHEN** a position bought 10 days ago has the largest gain of the period
- **THEN** it is not listed among the contributors and its table row is marked as a short holding.

#### Scenario: Period follows the Performance view
- **WHEN** the user selects 3 years in the Performance view and switches to Overview
- **THEN** the contributors are those of the 3-year period and are labelled with it.

### Requirement: Performance section without scripts
Without scripts the Performance view SHALL show the 1-year key figures and instrument table, followed by the
value bridge, the contributions by instrument kind and the open lots one below the other.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** the 1-year figures are shown with all sub-tab content, and only the period selector, the sub-tabs, sorting and grouping are unavailable.

### Requirement: Period selector
The Performance view SHALL offer the periods year to date, 1 year, 3 years and since the first trade, with
1 year as the default. A period that is not available SHALL be shown as disabled with its reason. The selection
SHALL be kept in the page address and SHALL apply to every part of the view and to the Overview figures that
depend on a period.

#### Scenario: Switch period
- **WHEN** the user selects 3 years
- **THEN** the key figures, the instrument table and every sub-tab show the 3-year figures, using only data embedded in the page.

#### Scenario: Reload
- **WHEN** the user reloads the page after selecting year to date
- **THEN** the Performance view shows year to date.
