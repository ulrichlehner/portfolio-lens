## MODIFIED Requirements

### Requirement: Period selector
The Performance and the Overview view SHALL offer the periods year to date, 1 year, 2 years, 3 years, 5 years,
10 years and since the first trade, with 1 year as the default. A period that is not available SHALL be shown as
disabled with its reason. The selection SHALL be one for both views, kept in the page address, and SHALL apply to
every part of both views that depends on a period.

#### Scenario: Switch period
- **WHEN** the user selects 3 years
- **THEN** the key figures, the instrument table and every sub-tab show the 3-year figures, using only data embedded in the page.

#### Scenario: Reload
- **WHEN** the user reloads the page after selecting year to date
- **THEN** the Performance view shows year to date.

#### Scenario: Overview follows
- **WHEN** the user selects 5 years in the Overview and then opens the Performance view
- **THEN** both views show the 5-year figures, and the 5-year tab is selected in both toolbars.

### Requirement: Performance section without scripts
Without scripts the Performance view SHALL show the key figures and instrument table of the default period,
followed by its value bridge, the contributions by instrument kind and the open lots one below the other. The
other periods SHALL NOT be shown.

#### Scenario: Scripts disabled
- **WHEN** the page is opened with scripts disabled
- **THEN** the 1-year figures are shown with all sub-tab content, and only the period selector, the sub-tabs, sorting and grouping are unavailable.

## ADDED Requirements

### Requirement: Same key figures in every period
Every period SHALL show the same key figure tiles in the same places. A figure that a period cannot show, such as
the benchmark return when the benchmark prices do not cover the period, SHALL be a muted tile with "not available"
and its reason as the context line, instead of a missing tile or a notice below the row.

#### Scenario: Benchmark not covering the period
- **WHEN** the user switches from 3 years to since the first trade and the benchmark prices start after the first trade
- **THEN** the row keeps five tiles of the same width; the benchmark return and excess tiles read "not available" with the reason, and no line appears below the row.
